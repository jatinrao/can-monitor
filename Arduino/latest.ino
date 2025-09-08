#include <SPI.h>
#include <mcp2515.h>

// Chip Select pin for MCP2515
MCP2515 mcp2515(10);

// Different operating modes
enum TestMode {
  MODE_LOOPBACK,
  MODE_SENDER,
  MODE_RECEIVER,
  MODE_SNIFFER,
  MODE_OBD,
  MODE_HYBRID
};

//  Select Mode
TestMode mode = MODE_HYBRID;

// Get mode name as string (used as Node ID)
String modeToString(TestMode m) {
  switch (m) {
    case MODE_LOOPBACK: return "LOOPBACK";
    case MODE_SENDER: return "SENDER";
    case MODE_RECEIVER: return "RECEIVER";
    case MODE_SNIFFER: return "SNIFFER";
    case MODE_OBD: return "OBD";
    case MODE_HYBRID: return "HYBRID";
    default: return "UNKNOWN";
  }
}

String nodeId = modeToString(mode);

// ---------- Globals ----------
uint32_t lastStat = 0;
uint32_t frameCount = 0;
String inputBuffer = "";

// Heartbeat
uint32_t lastHeartbeat = 0;
const uint32_t HEARTBEAT_INTERVAL = 2000; // ms

// ---------- Helper: Print a CAN frame in structured format ----------
void printFrame(const struct can_frame &frame, bool tx = false) {
  // Format: CAN|direction|id|dlc|data_hex|data_ascii
  Serial.print("CAN|");
  Serial.print(tx ? "TX" : "RX");
  Serial.print("|");
  Serial.print(frame.can_id, HEX);
  Serial.print("|");
  Serial.print(frame.can_dlc);
  Serial.print("|");
  
  // Hex data
  for (uint8_t i = 0; i < frame.can_dlc; i++) {
    if (frame.data[i] < 16) Serial.print('0');
    Serial.print(frame.data[i], HEX);
    if (i < frame.can_dlc - 1) Serial.print(" ");
  }
  Serial.print("|");
  
  // ASCII representation
  for (uint8_t i = 0; i < frame.can_dlc; i++) {
    char c = (char)frame.data[i];
    if (c >= 32 && c <= 126) {
      Serial.print(c);
    } else if (c == '\0') {
      break;
    } else {
      Serial.print('.');
    }
  }
  Serial.println();
}

// ---------- Setup ----------
void setup() {
  Serial.begin(115200);
  while (!Serial) {}

  SPI.begin();
  mcp2515.reset();

  if (mcp2515.setBitrate(CAN_500KBPS, MCP_8MHZ) != MCP2515::ERROR_OK) {
    Serial.println("ERROR|SYSTEM|Bitrate setup failed!");
    while (1);
  }

  switch (mode) {
    case MODE_LOOPBACK: mcp2515.setLoopbackMode(); break;
    case MODE_SENDER:
    case MODE_RECEIVER:
    case MODE_OBD:
    case MODE_HYBRID: mcp2515.setNormalMode(); break;
    case MODE_SNIFFER: mcp2515.setListenOnlyMode(); break;
  }

  // Announce node info
  Serial.print("NODE|");
  Serial.print(nodeId);
  Serial.print("|");
  Serial.println(mode == MODE_HYBRID ? "HYBRID" : "NORMAL");
}

// ---------- Loop ----------
void loop() {
  struct can_frame rx;

  // --------------- SENDER + HYBRID: keyboard input ---------------
  if ((mode == MODE_SENDER || mode == MODE_HYBRID) && Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      if (inputBuffer.length() > 0) {
        Serial.print("USER|INPUT|");
        Serial.println(inputBuffer);
        sendStringOverCAN(inputBuffer);
        inputBuffer = "";
      }
    } else {
      inputBuffer += c;
    }
  }

  // --------------- RECEIVER + HYBRID ----------------
  if ((mode == MODE_RECEIVER || mode == MODE_HYBRID) &&
      mcp2515.readMessage(&rx) == MCP2515::ERROR_OK) {
    Serial.print("CAN_PEER|ID:");
    Serial.println(rx.can_id, HEX);
    frameCount++;
    printFrame(rx, false);
  }

  // --------------- Heartbeat ----------------
  if (millis() - lastHeartbeat > HEARTBEAT_INTERVAL) {
    lastHeartbeat = millis();
    sendHeartbeat();
  }

  // --------------- Stats ----------------
  if (millis() - lastStat > 5000) {
    lastStat = millis();
    Serial.print("STAT|FRAMES|");
    Serial.println(frameCount);
    frameCount = 0;
  }
}

// ---------- Send string in 8-byte CAN chunks ----------
void sendStringOverCAN(const String &msg) {
  int len = msg.length();
  int pos = 0;

  Serial.print("MSG|SEND|");
  Serial.println(msg);

  while (pos < len) {
    struct can_frame tx;
    tx.can_id = 0x321;
    tx.can_dlc = 0;

    for (int i = 0; i < 8 && pos < len; i++) {
      tx.data[i] = msg[pos++];
      tx.can_dlc++;
    }

    if (pos >= len && tx.can_dlc < 8) {
      tx.data[tx.can_dlc++] = '\0';
    }

    if (mcp2515.sendMessage(&tx) == MCP2515::ERROR_OK) {
      printFrame(tx, true);
    } else {
      Serial.println("ERROR|CAN|TX failed");
    }
  }

  if (len % 8 == 0) {
    struct can_frame endFrame;
    endFrame.can_id = 0x321;
    endFrame.can_dlc = 1;
    endFrame.data[0] = '\0';
    mcp2515.sendMessage(&endFrame);
  }
}

// ---------- Send heartbeat ----------
void sendHeartbeat() {
  struct can_frame hb;
  hb.can_id = 0x100 + (nodeId.charAt(0) % 0x7F);
  hb.can_dlc = 1;
  hb.data[0] = millis() / 1000;

  if (mcp2515.sendMessage(&hb) == MCP2515::ERROR_OK) {
    Serial.print("HB|SENT|");
    Serial.print(nodeId);
    Serial.print("|");
    Serial.println(hb.can_id, HEX);
    printFrame(hb, true);
  } else {
    Serial.println("ERROR|HB|TX failed");
  }
}