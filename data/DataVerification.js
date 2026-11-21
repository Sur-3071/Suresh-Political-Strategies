const fs = require("fs");
const path = require("path");

// Read voter JSON
const filePath = path.join(__dirname,"sampathnagaram.json");

const voters = JSON.parse(fs.readFileSync(filePath, "utf8"));

// Print Ward 6 names and gender
const ward6 = voters[9] || [];

console.log("\nWARD 6 VOTER DETAILS");
console.log("----------------------------");

ward6.forEach((voter, index) => {
    if(voter.gender === "Male") {
    console.log(`${voter.voter_no}. ${voter.voter_name} - ${voter.gender}`);
    }
});

console.log("----------------------------");
console.log("Total Voters:", ward6.length);