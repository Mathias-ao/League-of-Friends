/** Watch the calls a transaction makes, to fail or delay it at an exact point. Returns the undo. */
export function interceptTransactions(db,watch){
  const original=db.runTransaction;
  db.runTransaction=function(callback,options){
    return original.call(this,transaction=>callback(new Proxy(transaction,{get(target,name){
      const member=target[name];
      if(typeof member!=='function')return member;
      return name==='get'?async(...args)=>{await watch(name,args[0]);return member.apply(target,args);}:
        (...args)=>{watch(name,args[0]);member.apply(target,args);return transaction;};
    }})),options);
  };
  return ()=>{db.runTransaction=original;};
}
