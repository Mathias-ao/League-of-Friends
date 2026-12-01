import {isolatedStagingProject} from '../config/stagingProject.js';

const recordingUpdate='google.cloud.firestore.document.v1.updated';
const resultJobCreation='google.cloud.firestore.document.v1.created';
const pubsubEvent='google.cloud.pubsub.topic.v1.messagePublished';
const receiptPath=/^matches\/[A-Za-z0-9_-]{1,200}\/games\/[A-Za-z0-9_-]{1,200}\/recordingIngress\/[A-Za-z0-9_-]{1,200}$/;

const resultJobPath=/^processingJobs\/[A-Za-z0-9_-]{1,400}$/;

function object(value:unknown):Record<string,unknown>|undefined {
  return typeof value==='object'&&value!==null?value as Record<string,unknown>:undefined;
}

/** Recover Eventarc's binary Firestore event when the managed Framework
 * surfaces the unconverted Pub/Sub binding. Private destination IAM still
 * authenticates delivery. Each handler retains its transactional checks. */
function decodeFirestoreDelivery<T>(input:T,type:string,path:RegExp,env:NodeJS.ProcessEnv):T {
  const event=object(input);
  if(event?.type===type)return input;
  const project=isolatedStagingProject(env,false);
  const wrapped=event?.type===pubsubEvent?object(event.data):event?.type===undefined?event:undefined;
  const message=object(wrapped?.message);
  const attributes=object(message?.attributes);
  if(!project||!attributes||typeof message?.data!=='string'){
    throw new Error('Unrecognized Firestore event transport.');
  }
  const context=Object.fromEntries(Object.entries(attributes)
    .filter(([name,value])=>name.startsWith('ce-')&&typeof value==='string')
    .map(([name,value])=>[name.slice(3),value]));
  if(context.type!==type||context.specversion!=='1.0'||
    context.project!==project||context.location!=='europe-west1'||
    context.database!=='(default)'||context.namespace!=='(default)'||
    context.source!==`//firestore.googleapis.com/projects/${project}/databases/(default)`||
    context.datacontenttype!=='application/protobuf'||typeof context.id!=='string'||!context.id||
    typeof context.document!=='string'||!path.test(context.document)||
    context.subject!==`documents/${context.document}`||
    !message.data||!/^[A-Za-z0-9+/]+={0,2}$/.test(message.data)||message.data.length%4!==0){
    throw new Error('Invalid Firestore event envelope.');
  }
  return {...context,data:Buffer.from(message.data,'base64')} as T;
}

export function decodeRecordingReceiptEvent<T>(input:T,env=process.env):T {
  return decodeFirestoreDelivery(input,recordingUpdate,receiptPath,env);
}

export function decodeResultJobEvent<T>(input:T,env=process.env):T {
  return decodeFirestoreDelivery(input,resultJobCreation,resultJobPath,env);
}
