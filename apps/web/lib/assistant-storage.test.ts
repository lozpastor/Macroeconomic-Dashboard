import {afterEach,expect,it,vi} from "vitest";
import {appendMessages,newConversation,newWorkspace} from "./assistant-conversation";
afterEach(()=>vi.unstubAllGlobals());
it("persists and restores separate complete chats using the IndexedDB adapter",async()=>{
 // Simulate the asynchronous IndexedDB request/transaction contract without a browser.
 // A browser smoke test is separately available in scripts/test-macro-ai-workspace.py.
 let stored:unknown,created=false;
 const database={
  createObjectStore:()=>{created=true;},
  transaction:(_name:string,mode:string)=>{
   const tx:{oncomplete?:()=>void;objectStore:()=>unknown}={objectStore:()=>({
    get:(key:string)=>{expect(key).toBe("current");const req:{result?:unknown;onsuccess?:()=>void}={};queueMicrotask(()=>{req.result=structuredClone(stored);req.onsuccess?.();});return req;},
    put:(value:unknown,key:string)=>{expect(mode).toBe("readwrite");expect(key).toBe("current");stored=structuredClone(value);queueMicrotask(()=>tx.oncomplete?.());}
   })};return tx;
  },
 };
 const mock={open:(name:string,version:number)=>{
  expect(name).toBe("macro-ai-workspace-v1");expect(version).toBe(1);
  const req:{result:typeof database;onupgradeneeded?:()=>void;onsuccess?:()=>void}={result:database};
  queueMicrotask(()=>{req.onupgradeneeded?.();req.onsuccess?.();});return req;
 }};
 vi.stubGlobal("indexedDB",mock);
 const {readWorkspace,writeWorkspace}=await import("./assistant-storage");
 expect(await readWorkspace()).toBeUndefined();expect(created).toBe(true);
 const a=appendMessages(newConversation("a"),[{role:"user",text:"Mi análisis de deuda"},{role:"assistant",text:"Una respuesta"}]);
 const b=appendMessages(newConversation("b"),[{role:"user",text:"Mi análisis comercial"}]);
 const workspace={...newWorkspace("a"),chats:[a,b],activeId:"b",width:1000,historyOpen:true};
 await writeWorkspace(workspace);expect(await readWorkspace()).toEqual(workspace);
 // A deletion and a new active chat are persisted, not just appended.
 await writeWorkspace({...workspace,chats:[a],activeId:"a",width:600});expect(await readWorkspace()).toMatchObject({chats:[a],activeId:"a",width:600});
});
