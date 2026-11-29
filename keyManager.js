// Load the keys from the .env file
const API_KEYS = [
  process.env.FOOTBALL_API_KEY_1,
  process.env.FOOTBALL_API_KEY_2
].filter(key => key); // Removes any empty keys

let currentKeyIndex = 0;

function getActiveKey() {
  if (API_KEYS.length === 0) {
    console.error("🚨 NO API KEYS FOUND IN .env FILE!");
    return null;
  }
  return API_KEYS[currentKeyIndex];
}

function rotateKey() {
  if (API_KEYS.length <= 1) {
    console.log("⚠️ Cannot rotate: Only 1 API key available.");
    return;
  }
  currentKeyIndex = (currentKeyIndex + 1) % API_KEYS.length;
  console.log(`🔄 Rotating to API Key #${currentKeyIndex + 1}`);
}

// THIS WAS MISSING!
function getKeyCount() {
  return API_KEYS.length;
}

module.exports = { getActiveKey, rotateKey, getKeyCount };
