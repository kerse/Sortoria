const expectedNode = "24.18.0";
const actualNode = process.versions.node;

if (actualNode !== expectedNode) {
  console.error(`Expected Node.js ${expectedNode}, received ${actualNode}.`);
  process.exitCode = 1;
} else {
  console.log(`Node.js ${actualNode} matches .node-version.`);
}
