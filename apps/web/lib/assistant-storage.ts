import type {Workspace} from "./assistant-conversation";
const NAME="macro-ai-workspace-v1";
let connection:Promise<IDBDatabase>|undefined;
function db(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  const req=indexedDB.open(NAME,1);
  req.onupgradeneeded=()=>{req.result.createObjectStore("workspaces");};
  req.onsuccess=()=>{const result=req.result;result.onversionchange=()=>{result.close();connection=undefined;};resolve(result);};
  req.onerror=()=>{connection=undefined;reject(req.error);};
 });
 return connection;
}
export async function readWorkspace():Promise<Workspace|undefined>{
 const database=await db();
 return new Promise((resolve,reject)=>{
  const req=database.transaction("workspaces","readonly").objectStore("workspaces").get("current");
  req.onsuccess=()=>{const v=req.result as Workspace|undefined;resolve(v?.version===1&&Array.isArray(v.chats)&&v.chats.length&&v.chats.some(c=>c.id===v.activeId)?v:undefined);};
  req.onerror=()=>reject(req.error);
 });
}
export async function writeWorkspace(workspace:Workspace):Promise<void>{
 const database=await db();
 return new Promise((resolve,reject)=>{
  const tx=database.transaction("workspaces","readwrite");
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  tx.objectStore("workspaces").put(workspace,"current");
 });
}
