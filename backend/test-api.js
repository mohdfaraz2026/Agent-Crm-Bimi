const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');
require('dotenv').config();

const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjY5ODJlMTZkMTI3YzZlZDAxZjg3M2VhNSIsInJvbGUiOiJTVVBFUl9BRE1JTiIsImlhdCI6MTc3NDE4NjI4NywiZXhwIjoxNzc0MjcyNjg3fQ.G1w05tz48U6zHJeLiTZzDuW1rwQuiVZB1h_9A-77aLM'; // From previous step

async function testApi() {
  const form = new FormData();
  // Create a dummy Excel file or just test payload 
  fs.writeFileSync('dummy.xlsx', 'dummy content');
  form.append('file', fs.createReadStream('dummy.xlsx'));
  form.append('intervalMinutes', '1');

  try {
    const res = await axios.post('http://localhost:5050/api/agents/bulk', form, {
      headers: { ...form.getHeaders(), Authorization: `Bearer ${TOKEN}` }
    });
    console.log("Response:", res.data);
  } catch (err) {
    console.log("Error:", err.response ? err.response.data : err.message);
  }
}
testApi();
