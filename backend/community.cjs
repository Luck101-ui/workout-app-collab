// Run the same group and challenge rules as the app, with only the actor's
// authorized social records and their own completed sessions as input.
const domain = require('./static/groups.js');
const {state, command, args, sessions} = JSON.parse(require('node:fs').readFileSync(0,'utf8'));
try {
  const result = domain.apply(state,command,args,sessions);
  process.stdout.write(JSON.stringify({state,result}));
} catch (error) {
  process.stdout.write(JSON.stringify({error:error.message}));
}
