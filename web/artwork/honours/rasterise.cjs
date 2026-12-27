const {chromium}=require('playwright'),fs=require('fs');
(async()=>{
  const dir=process.argv[2],jobs=JSON.parse(fs.readFileSync(dir+'/jobs.json')),browser=await chromium.launch(),page=await browser.newPage();
  for(const [name,svg] of Object.entries(jobs)){
    const [width,height]=['width','height'].map(side=>+svg.match(new RegExp(side+'="(\\d+)"'))[1]);
    await page.setViewportSize({width,height});
    await page.setContent('<body style="margin:0;background:transparent">'+svg.replace('<svg','<svg style="display:block"'));
    await page.screenshot({path:`${dir}/${name}.png`,omitBackground:true});
  }
  await browser.close();
})();
