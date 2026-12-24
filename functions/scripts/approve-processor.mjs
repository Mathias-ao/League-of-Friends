#!/usr/bin/env node
/**
 * Adds one recording processor to the owner's approved list on EU staging, so that Games it reads count for
 * Relationships, Reputation and Personality. Run it only on the owner's decision, once per worker release, before
 * uploads are restored. It only adds: earlier processors and every other approval stay as they are.
 *
 *   npm run build
 *   node scripts/approve-processor.mjs <processor revision> <link to the owner's approval comment>
 */
import {applicationDefault,initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {EU_STAGING_PROJECT} from '../lib/config/stagingProject.js';
import {approveProcessor} from '../lib/integration/approvedProcessors.js';

const [processor,approval]=process.argv.slice(2);
try{
  const db=getFirestore(initializeApp({projectId:EU_STAGING_PROJECT,credential:applicationDefault()}));
  console.log(await approveProcessor(db,processor??'',approval??'')+' on '+EU_STAGING_PROJECT+': '+processor);
}catch(error){console.error('NOT APPROVED: '+error.message);process.exitCode=1;}
