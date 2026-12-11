import './review.css';

const silverMarch=(query:string)=>'/tests/silver-march-preview.html?'+query;
const scenarios:Record<string,{path:string;guide:string}>={
  gallery:{path:silverMarch('retainer=A&state=pre'),guide:'Select a Retainer in the portrait rail. Open their record to review the profile dialog.'},
  profile:{path:silverMarch('retainer=A&state=post&profile=dialog'),guide:'Review the profile, then close it to return to the War Room.'},
  quiet:{path:silverMarch('retainer=A&state=post&roster=small&deeds=quiet'),guide:'Enter the War Room if the Grand Opening appears. The small chamber uses pending trophy and deed states.'},
  occupied:{path:silverMarch('retainer=A&state=post&roster=established&deeds=occupied'),guide:'Enter the War Room if prompted. The trophy holders and deed in this case are fictional.'},
  expanded:{path:silverMarch('retainer=A&state=post&roster=expanded&deeds=occupied'),guide:'Compare the expanded wings and their stable portrait positions.'},
  relationship:{path:silverMarch('retainer=D&state=post&roster=established&deeds=occupied'),guide:'Turn on All threads. Hover a portrait, select Baldwin’s seal, or open Cedric’s gauntlet in the header. Forged Relationships and the Challenge Board sit beneath the screen.'},
  'chronicle-new':{path:silverMarch('retainer=H&state=pre&chronicle=1'),guide:'Hugh’s Personal Leaf shows the new Retainer’s opening inscription.'},
  'chronicle-developing':{path:silverMarch('retainer=B&state=pre&chronicle=1'),guide:'Use the bookmarks to inspect Baldwin’s emerging Battle history.'},
  'chronicle-mature':{path:silverMarch('retainer=A&state=pre&chronicle=1'),guide:'Use the bookmarks to compare Aldric’s Personal Leaf, chronicle accounts and relationships across the book.'},
  inscription:{path:'/tests/design-review/first-inscription.html',guide:'The preview opens at the welcome. Choose the six answers and review the passage. Reloading the scenario resets it.'},
};

const scenario=document.querySelector<HTMLSelectElement>('#scenario')!;
const viewport=document.querySelector<HTMLSelectElement>('#viewport')!;
const preview=document.querySelector<HTMLIFrameElement>('#preview')!;
const wrapper=document.querySelector<HTMLElement>('#preview-frame')!;
const standalone=document.querySelector<HTMLAnchorElement>('#open-scenario')!;
const guide=document.querySelector<HTMLParagraphElement>('#scenario-guide')!;
const incoming=new URLSearchParams(location.search);
const requested=incoming.get('scenario');
scenario.value=requested&&Object.hasOwn(scenarios,requested)?requested:'relationship';
viewport.value=incoming.get('view')==='phone'?'phone':'desktop';

function update(){
  const item=scenarios[scenario.value];
  if(preview.getAttribute('src')!==item.path)preview.src=item.path;
  preview.title=scenario.options[scenario.selectedIndex].text;
  standalone.href=item.path;
  guide.textContent=item.guide;
  wrapper.classList.toggle('phone',viewport.value==='phone');
  const url=new URL(location.href);
  url.searchParams.set('scenario',scenario.value);
  url.searchParams.set('view',viewport.value);
  history.replaceState(null,'',url);
}
scenario.addEventListener('change',update);
viewport.addEventListener('change',update);
update();
