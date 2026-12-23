// Typed relational source metadata. Domain entities use explicit schema tables.
export function encodeProvenance(owner_key,value,add){
  let position=0;
  const visit=(value,path,parent_path,member_name)=>{
    const value_type=value===null?'null':Array.isArray(value)?'array':typeof value;
    if(!['null','array','object','string','number','boolean'].includes(value_type))throw Error('Unsupported import provenance');
    add({owner_key,path,parent_path,member_name,position:position++,value_type,text_value:value_type==='string'?value:null,number_value:['number','boolean'].includes(value_type)?Number(value):null});
    if(value_type==='array'||value_type==='object')for(const[k,v]of Object.entries(value))visit(v,path+'/'+k.replaceAll('~','~0').replaceAll('/','~1'),path,k);
  };
  visit(value,'',null,null);
}
export function decodeProvenance(rows,owner){
  const nodes=rows.filter(r=>r.owner_key===owner).sort((a,b)=>a.position-b.position);if(!nodes.length)return undefined;
  const values=new Map();let root;
  for(const n of nodes){const value=n.value_type==='array'?[]:n.value_type==='object'?{}:n.value_type==='null'?null:n.value_type==='boolean'?!!n.number_value:n.value_type==='number'?n.number_value:n.text_value;
    if(n.parent_path===null)root=value;else Object.defineProperty(values.get(n.parent_path),n.member_name,{value,writable:true,enumerable:true,configurable:true});values.set(n.path,value);
  }return root;
}
