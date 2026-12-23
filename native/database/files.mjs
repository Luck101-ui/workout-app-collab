import { readFile } from 'node:fs/promises';
export async function readMigrations(){return Promise.all(['001_relational','002_mobile','003_existing_features','004_feature_parity','005_current_views','006_mapping_and_plan_context'].map(async(name,index)=>({version:index+1,ownsTransaction:[0,1,5].includes(index),sql:await readFile(new URL('./migrations/'+name+'.sql',import.meta.url),'utf8')})));}
