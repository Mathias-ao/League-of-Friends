import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {buildSilverMarchPreviewData} from './silver-march-preview-data.mjs';
export const SILVER_MARCH_DATA_PATH=fileURLToPath(new URL('../../../web/tests/silver-march/data.generated.json',import.meta.url));
export const serialise=()=>JSON.stringify(buildSilverMarchPreviewData(),null,1)+'\n';
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  writeFileSync(SILVER_MARCH_DATA_PATH,serialise());
  console.log('wrote',SILVER_MARCH_DATA_PATH);
}
