#include <SPI.h>
#include <mcp2515.h>

MCP2515 mcp2515(10); // CS on D10

// Define message structures for standard OBD-II data
struct ENGINE_DATA_msg {
  double RPM;              // PID 0x0C
  double Speed;            // PID 0x0D  
  double EngineLoad;       // PID 0x04
  double ThrottlePosition; // PID 0x11
};
ENGINE_DATA_msg ENGINE_DATA_decoded;
bool ENGINE_DATA_received = false;

struct TEMPERATURE_DATA_msg {
  double CoolantTemp;      // PID 0x05
  double IntakeAirTemp;    // PID 0x0F
};
TEMPERATURE_DATA_msg TEMPERATURE_DATA_decoded;
bool TEMPERATURE_DATA_received = false;

struct FUEL_DATA_msg {
  double FuelLevel;        // PID 0x2F
  double ShortTermFuelTrim; // PID 0x06
  double LongTermFuelTrim;  // PID 0x07
};
FUEL_DATA_msg FUEL_DATA_decoded;
bool FUEL_DATA_received = false;

struct SYSTEM_DATA_msg {
  double ControlModuleVoltage; // PID 0x42
  double RuntimeSinceStart;    // PID 0x1F
  double DistanceSinceClear;   // PID 0x31
};
SYSTEM_DATA_msg SYSTEM_DATA_decoded;
bool SYSTEM_DATA_received = false;

// OBD-II response tracking
struct OBD_Response {
  uint8_t mode;
  uint8_t pid;
  uint8_t data[4];
  uint8_t length;
};

// Decode functions for OBD-II responses
void decode_ENGINE_DATA(const OBD_Response &response) {
  switch(response.pid) {
    case 0x0C: // Engine RPM
      ENGINE_DATA_decoded.RPM = ((response.data[0] * 256) + response.data[1]) / 4.0;
      break;
    case 0x0D: // Vehicle Speed
      ENGINE_DATA_decoded.Speed = response.data[0]; // km/h
      break;
    case 0x04: // Calculated Engine Load
      ENGINE_DATA_decoded.EngineLoad = (response.data[0] * 100.0) / 255.0; // %
      break;
    case 0x11: // Throttle Position
      ENGINE_DATA_decoded.ThrottlePosition = (response.data[0] * 100.0) / 255.0; // %
      break;
  }
  ENGINE_DATA_received = true;
}

void decode_TEMPERATURE_DATA(const OBD_Response &response) {
  switch(response.pid) {
    case 0x05: // Engine Coolant Temperature
      TEMPERATURE_DATA_decoded.CoolantTemp = response.data[0] - 40; // °C
      break;
    case 0x0F: // Intake Air Temperature
      TEMPERATURE_DATA_decoded.IntakeAirTemp = response.data[0] - 40; // °C
      break;
  }
  TEMPERATURE_DATA_received = true;
}

void decode_FUEL_DATA(const OBD_Response &response) {
  switch(response.pid) {
    case 0x2F: // Fuel Tank Level Input
      FUEL_DATA_decoded.FuelLevel = (response.data[0] * 100.0) / 255.0; // %
      break;
    case 0x06: // Short Term Fuel Trim - Bank 1
      FUEL_DATA_decoded.ShortTermFuelTrim = (response.data[0] - 128) * (100.0/128.0); // %
      break;
    case 0x07: // Long Term Fuel Trim - Bank 1
      FUEL_DATA_decoded.LongTermFuelTrim = (response.data[0] - 128) * (100.0/128.0); // %
      break;
  }
  FUEL_DATA_received = true;
}

void decode_SYSTEM_DATA(const OBD_Response &response) {
  switch(response.pid) {
    case 0x42: // Control module voltage
      SYSTEM_DATA_decoded.ControlModuleVoltage = ((response.data[0] * 256) + response.data[1]) / 1000.0; // V
      break;
    case 0x1F: // Run time since engine start
      SYSTEM_DATA_decoded.RuntimeSinceStart = (response.data[0] * 256) + response.data[1]; // seconds
      break;
    case 0x31: // Distance traveled since codes cleared
      SYSTEM_DATA_decoded.DistanceSinceClear = (response.data[0] * 256) + response.data[1]; // km
      break;
  }
  SYSTEM_DATA_received = true;
}

// OBD-II request function
void sendOBDRequest(uint8_t mode, uint8_t pid) {
  struct can_frame request;
  request.can_id = 0x7DF; // OBD-II broadcast ID
  request.can_dlc = 8;
  request.data[0] = 0x02; // Length
  request.data[1] = mode; // Mode (0x01 for live data)
  request.data[2] = pid;  // Parameter ID
  request.data[3] = 0x00; // Padding
  request.data[4] = 0x00;
  request.data[5] = 0x00;
  request.data[6] = 0x00;
  request.data[7] = 0x00;
  
  if (mcp2515.sendMessage(&request) != MCP2515::ERROR_OK) {
    Serial.print("Failed to send OBD request for PID: 0x");
    Serial.println(pid, HEX);
  }
}

// Process OBD-II response
void processOBDResponse(const struct can_frame &frame) {
  // Check if it's a valid OBD-II response (7E8-7EF range)
  if (frame.can_id < 0x7E8 || frame.can_id > 0x7EF) return;
  
  // Check for positive response to Mode 01
  if (frame.data[0] < 3 || frame.data[1] != 0x41) return;
  
  OBD_Response response;
  response.mode = frame.data[1];
  response.pid = frame.data[2];
  response.length = frame.data[0] - 2;
  
  // Copy response data
  for (int i = 0; i < response.length && i < 4; i++) {
    response.data[i] = frame.data[3 + i];
  }
  
  // Route to appropriate decoder based on PID
  switch(response.pid) {
    // Engine data PIDs
    case 0x0C: // RPM
    case 0x0D: // Speed
    case 0x04: // Engine Load
    case 0x11: // Throttle Position
      decode_ENGINE_DATA(response);
      break;
      
    // Temperature data PIDs  
    case 0x05: // Coolant Temperature
    case 0x0F: // Intake Air Temperature
      decode_TEMPERATURE_DATA(response);
      break;
      
    // Fuel data PIDs
    case 0x2F: // Fuel Level
    case 0x06: // Short Term Fuel Trim
    case 0x07: // Long Term Fuel Trim
      decode_FUEL_DATA(response);
      break;
      
    // System data PIDs
    case 0x42: // Control Module Voltage
    case 0x1F: // Runtime Since Start
    case 0x31: // Distance Since Clear
      decode_SYSTEM_DATA(response);
      break;
      
    default:
      Serial.print("Unknown PID: 0x");
      Serial.println(response.pid, HEX);
      break;
  }
}

void setup() {
  Serial.begin(115200);
  while (!Serial) {}

  SPI.begin();
  mcp2515.reset();
  mcp2515.setBitrate(CAN_500KBPS, MCP_8MHZ); // Standard OBD-II is usually 500kbps
  mcp2515.setNormalMode();
  
  Serial.println("OBD-II Data Logger Started");
  delay(1000); // Give ECU time to initialize
}

void loop() {
  // Read incoming CAN messages
  struct can_frame rx;
  if (mcp2515.readMessage(&rx) == MCP2515::ERROR_OK) {
    processOBDResponse(rx);
  }

  // Request OBD-II data every 2 seconds
  static uint32_t last_request = 0;
  static uint8_t request_index = 0;
  
  if (millis() - last_request > 200) { // 200ms between requests
    last_request = millis();
    
    // Array of PIDs to request
    uint8_t pids[] = {
      0x0C, // Engine RPM
      0x0D, // Vehicle Speed
      0x04, // Engine Load
      0x11, // Throttle Position
      0x05, // Coolant Temperature
      0x0F, // Intake Air Temperature
      0x2F, // Fuel Level
      0x06, // Short Term Fuel Trim
      0x07, // Long Term Fuel Trim
      0x42, // Control Module Voltage
      0x1F, // Runtime Since Start
      0x31  // Distance Since Clear
    };
    
    sendOBDRequest(0x01, pids[request_index]);
    request_index = (request_index + 1) % (sizeof(pids) / sizeof(pids[0]));
  }

  // Print all values every 3 seconds
  static uint32_t last_print = 0;
  if (millis() - last_print > 3000) {
    last_print = millis();
    
    Serial.println("=== OBD-II DATA ===");
    
    // Engine Data
    Serial.print("ENGINE_DATA.RPM = ");
    if (ENGINE_DATA_received) {
      Serial.print(ENGINE_DATA_decoded.RPM);
    } else {
      Serial.print("NA");
    }
    Serial.println(" rpm");
    
    Serial.print("ENGINE_DATA.Speed = ");
    if (ENGINE_DATA_received) {
      Serial.print(ENGINE_DATA_decoded.Speed);
    } else {
      Serial.print("NA");
    }
    Serial.println(" km/h");
    
    Serial.print("ENGINE_DATA.EngineLoad = ");
    if (ENGINE_DATA_received) {
      Serial.print(ENGINE_DATA_decoded.EngineLoad);
    } else {
      Serial.print("NA");
    }
    Serial.println(" %");
    
    Serial.print("ENGINE_DATA.ThrottlePosition = ");
    if (ENGINE_DATA_received) {
      Serial.print(ENGINE_DATA_decoded.ThrottlePosition);
    } else {
      Serial.print("NA");
    }
    Serial.println(" %");
    
    // Temperature Data
    Serial.print("TEMPERATURE_DATA.CoolantTemp = ");
    if (TEMPERATURE_DATA_received) {
      Serial.print(TEMPERATURE_DATA_decoded.CoolantTemp);
    } else {
      Serial.print("NA");
    }
    Serial.println(" °C");
    
    Serial.print("TEMPERATURE_DATA.IntakeAirTemp = ");
    if (TEMPERATURE_DATA_received) {
      Serial.print(TEMPERATURE_DATA_decoded.IntakeAirTemp);
    } else {
      Serial.print("NA");
    }
    Serial.println(" °C");
    
    // Fuel Data
    Serial.print("FUEL_DATA.FuelLevel = ");
    if (FUEL_DATA_received) {
      Serial.print(FUEL_DATA_decoded.FuelLevel);
    } else {
      Serial.print("NA");
    }
    Serial.println(" %");
    
    Serial.print("FUEL_DATA.ShortTermFuelTrim = ");
    if (FUEL_DATA_received) {
      Serial.print(FUEL_DATA_decoded.ShortTermFuelTrim);
    } else {
      Serial.print("NA");
    }
    Serial.println(" %");
    
    Serial.print("FUEL_DATA.LongTermFuelTrim = ");
    if (FUEL_DATA_received) {
      Serial.print(FUEL_DATA_decoded.LongTermFuelTrim);
    } else {
      Serial.print("NA");
    }
    Serial.println(" %");
    
    // System Data
    Serial.print("SYSTEM_DATA.ControlModuleVoltage = ");
    if (SYSTEM_DATA_received) {
      Serial.print(SYSTEM_DATA_decoded.ControlModuleVoltage);
    } else {
      Serial.print("NA");
    }
    Serial.println(" V");
    
    Serial.print("SYSTEM_DATA.RuntimeSinceStart = ");
    if (SYSTEM_DATA_received) {
      Serial.print(SYSTEM_DATA_decoded.RuntimeSinceStart);
    } else {
      Serial.print("NA");
    }
    Serial.println(" sec");
    
    Serial.print("SYSTEM_DATA.DistanceSinceClear = ");
    if (SYSTEM_DATA_received) {
      Serial.print(SYSTEM_DATA_decoded.DistanceSinceClear);
    } else {
      Serial.print("NA");
    }
    Serial.println(" km");
    
    Serial.println("==================");
    Serial.println();
  }
}