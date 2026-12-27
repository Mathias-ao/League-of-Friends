/** Small choices of the viewer that outlast a visit, where the browser allows it. */
export const remembered=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
export const remember=(key:string,value:string)=>{try{localStorage.setItem(key,value);}catch{/* The choice then lasts for this visit. */}};
