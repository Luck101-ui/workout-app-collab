export class NativeDriver {
  constructor(sqlite,database){this.sqlite=sqlite;this.database=database;}
  async query(statement,values=[]){const r=await this.sqlite.query({database:this.database,statement,values,readonly:false});return(r.values||[]).filter(row=>!Array.isArray(row.ios_columns));}
  async execute(statements){await this.sqlite.execute({database:this.database,statements,transaction:false,readonly:false});}
  async batch(set){if(set.length)await this.sqlite.executeSet({database:this.database,set:set.map(item=>({...item,values:item.values||[]})),transaction:false,readonly:false});}
}
