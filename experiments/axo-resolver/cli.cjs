const fs = require('node:fs');
const path = require('node:path');
const {corpus,loadKeywordIndex,loadVectors,withModel} = require('./index.cjs');
const {compile,cosine} = require('./resolver.cjs');

async function main() {
  const [command,...args]=process.argv.slice(2);
  if(command==='build') {
    await loadKeywordIndex();
    await withModel(encode=>loadVectors(encode));
    console.log('Prepared',corpus.original.length,'articles and',corpus.passages.length,'passages for',corpus.edition);
    return;
  }
  if(!['ask','bench'].includes(command)||!args[0]) throw Error('Use build, ask "question" [--lexical] [--screen category] [--previous entry-id], or bench baseline.json');
  const lexical=args.includes('--lexical');
  const cases=command==='bench'?JSON.parse(fs.readFileSync(path.resolve(args[0]),'utf8')):[{query:args[0]}];
  const entries=new Set(corpus.original.map(e=>e.id));
  for(const c of cases) if(command==='bench'&&!entries.has(c.target)) throw Error('Unknown benchmark target '+c.target);
  const search=compile(corpus.passages,await loadKeywordIndex());
  const run=async encode=>{
    const vectors=encode?await loadVectors():null;
    // Encode questions individually, as in production, and evaluate every method on the same vector.
    const results=[];
    for(const c of cases) {
      const vector=encode?await encode([c.query]):null;
      const option=name=>args.includes(name)?args[args.indexOf(name)+1]:undefined;
      const r=search(c.query,{vector,vectors:vectors?.passages,previous:option('--previous'),screen:option('--screen'),choice:option('--choice')});
      const diagnostics={};
      for(const key of ['keyword','semantic','combined']) diagnostics[key]=r[key].slice(0,3).map(r.summary);
      if(command==='ask') { console.log(JSON.stringify({edition:corpus.edition,response:r.response,diagnostics},null,2));return; }
      const ranks={};
      for(const key of ['keyword','semantic','combined']) {
        const rank=r[key].findIndex(row=>row.p.id===c.target);
        ranks[key]=rank<0?null:rank+1;
      }
      if(vector) {
        const scored=corpus.original.map((e,i)=>({id:e.id,score:cosine(vector,vectors.original[i])}));
        scored.sort((a,b)=>b.score-a.score);
        ranks.original=scored.findIndex(row=>row.id===c.target)+1;
      }
      results.push({...c,ranks,response:r.response,diagnostics});
    }
    const scores={};
    for(const key of Object.keys(results[0].ranks)){
      scores[key]={top1:results.filter(r=>r.ranks[key]===1).length,top3:results.filter(r=>r.ranks[key]>0&&r.ranks[key]<=3).length};
    }
    const direct=results.filter(r=>r.response.kind==='answer');
    console.log(JSON.stringify({edition:corpus.edition,articles:entries.size,passages:corpus.passages.length,
      total:results.length,scores,direct:direct.length,directCorrectArticle:direct.filter(r=>r.response.entry===r.target).length,results},null,2));
  };
  if(lexical) await run(null);
  else await withModel(run);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
