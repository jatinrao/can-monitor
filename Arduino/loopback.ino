#include <SPI.h>
#include <mcp2515.h>

MCP2515 mcp2515(10); // CS on D10

enum TestMode {
  MODE_LOOPBACK,
  MODE_LISTEN_ONLY,
  MODE_NORMAL_OBD
};

TestMode mode = MODE_LOOPBACK; // <-- change this for quick testing

void printFrame(const struct can_frame &frame) {
  Serial.print("ID 0x"); Serial.print(frame.can_id, HEX);
  Serial.print(" DLC "); Serial.print(frame.can_dlc);
  Serial.print(" Data:");
  for (uint8_t i = 0; i < frame.can_dlc; i++) {
    Serial.print(' ');
    if (frame.data[i] < 16) Serial.print('0');
    Serial.print(frame.data[i], HEX);
  }
  Serial.println();
}

void setup() {x
  Serial.begin(115200);
  while (!Serial) {}

  SPI.begin();
  mcp2515.reset();

  // Try 500kbps @ 8MHz first (your board has 8 MHz crystal)
  if (mcp2515.setBitrate(CAN_500KBPS, MCP_8MHZ) != MCP2515::ERROR_OK) {
    Serial.println("Bitrate setup failed!");
    while (1);
  }

  switch (mode) {
    case MODE_LOOPBACK:
      if (mcp2515.setLoopbackMode() == MCP2515::ERROR_OK)
        Serial.println("Mode: LOOPBACK");
      break;
    case MODE_LISTEN_ONLY:
      if (mcp2515.setListenOnlyMode() == MCP2515::ERROR_OK)
        Serial.println("Mode: LISTEN-ONLY (sniffing bus)");
      break;
    case MODE_NORMAL_OBD:
      if (mcp2515.setNormalMode() == MCP2515::ERROR_OK)
        Serial.println("Mode: NORMAL (send + receive)");
      break;
  }
}

uint32_t lastTx = 0;
uint32_t lastStat = 0;
uint32_t frameCount = 0;

void loop() {
  // 1) TX test in LOOPBACK or NORMAL
  if (mode == MODE_LOOPBACK || mode == MODE_NORMAL_OBD) {
    if (millis() - lastTx > 2000) {
      lastTx = millis();

      struct can_frame tx;
      tx.can_id  = 0x123;
      tx.can_dlc = 8;
      for (int i = 0; i < 8; i++) tx.data[i] = i+1;

      if (mcp2515.sendMessage(&tx) == MCP2515::ERROR_OK) {
        Serial.print("TX: "); printFrame(tx);
      } else {
        Serial.println("TX Error");
      }

      // If in NORMAL_OBD, also send a PID request for Engine RPM
      if (mode == MODE_NORMAL_OBD) {
        struct can_frame req;
        req.can_id  = 0x7DF; // OBD-II broadcast
        req.can_dlc = 8;
        req.data[0] = 0x02; // 2 extra bytes
        req.data[1] = 0x01; // Mode 1: show current data
        req.data[2] = 0x0C; // PID 0C: RPM
        req.data[3] = req.data[4] = req.data[5] = req.data[6] = req.data[7] = 0x00;

        if (mcp2515.sendMessage(&req) == MCP2515::ERROR_OK) {
          Serial.println("OBD-II Request sent (RPM)");
        }
      }
    }
  }

  // 2) RX messages (all modes)
  struct can_frame rx;
  if (mcp2515.readMessage(&rx) == MCP2515::ERROR_OK) {
    Serial.print("RX: "); printFrame(rx);
    frameCount++;
  }

  // 3) Stats
  if (millis() - lastStat > 5000) {
    lastStat = millis();
    Serial.print("Frames in last 5s: ");
    Serial.println(frameCount);
    frameCount = 0;
  }
}
