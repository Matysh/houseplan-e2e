// #1451: production 2.5D on real HA. No UI Lab DOM/URL switches, mocked hass,
// private writes or intercepted saves. Only an isolated loopback seed is
// changed; screenshots are evidence, not an exact-pixel acceptance gate.
import {test,expect} from '@playwright/test';
import {isDeepStrictEqual} from 'node:util';
import {HA_URL} from '../scripts/users.mjs';
import {compareTags} from '../scripts/tags.mjs';
import {declaresValue,installedContract,installedRecord,requireHooks} from './lib/contract.mjs';
import {card,evidence,expectPlanDrawn} from './lib/ha-page.mjs';
import {coordinateWriteFields,importDocument,planConfig,planLayout,snapshotPlan,spaceOf,waitForConfig,wsCall} from './lib/ha-ws.mjs';
import {HP,hp} from './lib/hooks.mjs';
import {headerActionTarget} from './lib/header-actions.mjs';
import {enterEditor,field,leaveEditor,openPlan,selectSpace,settle,stage} from './lib/plan.mjs';
import {watchWrites} from './lib/beta4-regressions.mjs';

requireHooks(test,'stage@data-projection','stage@data-yaw','stage@data-rotation','stage@data-floor-scale-y',
  'decor@data-hp-furniture-volume','action','field','settings-section','rotate-right','mode-tab');

const FLOOR='f1',DESK='native-1451-desk',PC='native-1451-computer',SOFA='native-1451-sofa';
const ids=[DESK,PC,SOFA];
let seed;
test.beforeAll(async()=>{
  expect(['localhost','127.0.0.1','[::1]'],'this journey only mutates an isolated local HA').toContain(new URL(HA_URL).hostname);
  seed=await snapshotPlan();
});
test.beforeEach(async()=>{
  // The new DOM contract identifies this product generation. Missing backend
  // capability on that generation is a failure, not a silently passing skip.
  expect((await planConfig()).furniture_workstation_api).toBe(1);
});
test.afterEach(async({page})=>{
  await page.goto('about:blank');
  // Restore this file's own full snapshot, through the current importer. The
  // old generic config writer does not claim workstation capability and must
  // not be used to erase a linked workstation during teardown.
  if(seed)await importDocument(seed.document,{confirmMissingContent:true});
});

const object=(config,id)=>spaceOf(config,FLOOR).decor.find(item=>item.id===id);
const volume=(host,id)=>host.locator(hp('decor',{id,kind:'furniture','data-hp-furniture-volume':true}));
const plain=(host,id)=>host.locator('path'+hp('decor',{id,kind:'furniture'}));
const catalogImage=(host,id)=>host.locator('image'+hp('decor',{id,kind:'furniture'})+'[data-furniture-preview="catalog"]');
async function expectVolume(host, idsToCheck){
  const native=host.locator('canvas[data-hp-plan-3d]');
  await expect(native.or(volume(host,idsToCheck[0]).first()).first()).toBeAttached();
  if(!await native.count()){
    for(const id of idsToCheck)await expect(volume(host,id).first()).toBeVisible();
    return;
  }
  await expect(native).toHaveAttribute('data-hp-plan-3d-ready','');
  await expect(native).toBeVisible();
  await expect.poll(()=>host.evaluate((card,ids)=>{
    const renderer=card._plan3dHost, canvas=renderer?.canvas;
    if(!renderer?.viewport.painted?.complete||!canvas?.width||!canvas.height)return false;
    const sample=document.createElement('canvas');sample.width=sample.height=32;
    const ctx=sample.getContext('2d');ctx.drawImage(canvas,0,0,32,32);
    const alpha=ctx.getImageData(0,0,32,32).data;
    const {world}=renderer, input=renderer.presentation?.world;
    const stock=(input?.modelShapes??[]).filter(model=>'stock' in model);
    const loaded=(input?.modelShapes??[]).filter(model=>input.modelAssets?.has(model.asset_id));
    const stockGeometry=id=>{
      const shape=stock.find(model=>model.id===id);
      const asset=shape&&input.modelAssets?.get(shape.asset_id);
      if(!asset)return false;
      const wrapper=world.labModels.group.children[loaded.indexOf(shape)];
      let drawn=false;
      wrapper?.traverseVisible(mesh=>{
        drawn||=mesh.isMesh && mesh.geometry.getAttribute('position')?.count>0;
      });
      if(drawn)return true;
      // Closed stock meshes can be baked into a shared draw. Check rendered
      // batch vertices in the source model's bounds using its placed transform.
      const model=wrapper?.children[0];
      if(!model)return false;
      const inverse=model.matrixWorld.clone().invert();
      const [minX,minY,minZ]=asset.min;
      const [sizeX,sizeY,sizeZ]=asset.size;
      const epsilon=Math.max(sizeX,sizeY,sizeZ)*1e-4;
      const maxX=minX+sizeX,maxY=minY+sizeY,maxZ=minZ+sizeZ;
      const vertex=renderer.viewport.painted.camera.position.clone();
      let contained=0;
      for(const batch of world.labModels.stockBatches.children){
        if(!batch.visible)continue;
        const points=batch.geometry.getAttribute('position');
        for(let i=0;i<points.count;i++){
          vertex.fromBufferAttribute(points,i).applyMatrix4(batch.matrixWorld).applyMatrix4(inverse);
          if(vertex.x>=minX-epsilon&&vertex.x<=maxX+epsilon
            &&vertex.y>=minY-epsilon&&vertex.y<=maxY+epsilon
            &&vertex.z>=minZ-epsilon&&vertex.z<=maxZ+epsilon&&++contained>=3)return true;
        }
      }
      return false;
    };
    return {
      pixels:alpha.some((value,index)=>index%4===3&&value>200),
      missing:ids.filter(id=>!world.furniture.children.some(mesh=>mesh.name.startsWith('furniture:'+id+':')
        &&mesh.visible&&mesh.geometry.getAttribute('position').count>0)&&!stockGeometry(id)),
      loadedStock:stock.map(model=>model.id),
      stockBatches:world.labModels?.stockBatches.children.length,
      fallbackMeshes:world.furniture.children.length,
    };
  },idsToCheck),{message:'requested furniture belongs to the painted native scene',timeout:15000})
    .toMatchObject({pixels:true,missing:[]});
}
const pair=async()=>{const[c,l]=await Promise.all([planConfig(),planLayout()]);return{config:c.config,layout:l.layout,configRev:c.rev,layoutRev:l.rev};};

async function installFurniture(symbol='desk',legacyPair=false){
  const current=await planConfig(),config=structuredClone(current.config);
  const floor=spaceOf(config,FLOOR);expect(floor,'the synthetic seed has a canonical Ground Floor').toBeTruthy();
  expect(floor.rooms.length).toBeGreaterThan(0);
  expect((floor.decor||[]).some(item=>ids.includes(item.id))).toBe(false);
  const corner=symbol==='desk_corner';
  // Added to the already canonical seed: no invented graph or removal of seed
  // images. Desktop centre overlaps the usable rear wing of either desk.
  const desk={id:DESK,kind:'furniture',symbol,x:.25,y:.28,w:corner?.16:.14,h:corner?.15:.07,color:'#627783',opacity:1,width_cm:1};
  const pc={id:PC,kind:'furniture',symbol:'computer',x:corner?.29:.28,y:corner?.29:.285,w:.12,h:.06,color:'#627783',opacity:1,width_cm:1};
  // Exercise documents created before placement switched to a saved height.
  if(legacyPair){
    Object.assign(desk,{workstation:'mounted',workstation_tower_id:PC});
    Object.assign(pc,{workstation:'tower',x:pc.x+pc.w*.75,w:pc.w/4});
  }
  const sofa={id:SOFA,kind:'furniture',symbol:'sofa',x:.52,y:.29,w:.16,h:.09,color:'#627783',opacity:1,width_cm:1};
  // The added shapes were authored on a 5 cm grid. Preserve the physical
  // fixture in the space's actual coordinate system, not its raw numbers.
  const scale=5/(floor.coordinate_version===1?1:(floor.cell_cm??5));
  for(const item of [desk,pc,sofa])for(const key of ['x','y','w','h'])item[key]*=scale;
  floor.decor=[...(floor.decor||[]),desk,pc,sofa];
  floor.settings={...floor.settings,show_borders:true};
  config.settings={...config.settings,volumetric_view:false};
  await wsCall({type:'houseplan/config/set',config,expected_rev:current.rev,furniture_workstation_api:1,
    ...coordinateWriteFields(current),
    ...(current.opening_features_api===1?{opening_features_api:1}:{})});
  return waitForConfig(c=>!!object(c,SOFA)&&object(c,DESK)?.symbol===symbol);
}

async function enableVolume(host){
  await (await headerActionTarget(host,HP.settings)).click();
  const dialog=host.locator(HP.dialog('settings')).first();await expect(dialog).toBeVisible();
  const display = dialog.locator(hp('settings-section', { kind: 'general', section: 'display' }));
  const plan = dialog.locator(hp('settings-section', { kind: 'general', section: 'plan' }));
  await display.or(plan).first().click();
  const toggle=field(dialog,'gs-volumetric-view');
  await expect(toggle).toBeVisible();
  if(!await toggle.isChecked())await toggle.click();
  await expect(toggle).toBeChecked();
  await dialog.locator(HP.dialogConfirm).first().click();await expect(dialog).toBeHidden();
  await waitForConfig(c=>c.settings.volumetric_view===true,{message:'ordinary 2.5D setting persisted by real UI'});
  await expect(stage(host)).toHaveAttribute('data-projection','iso');
  await expectVolume(host,ids);
}

async function turn(host){
  const before=await stage(host).getAttribute('data-rotation');
  await (await headerActionTarget(host,hp('rotate-right'))).click();
  await expect(stage(host)).not.toHaveAttribute('data-rotation',before);await settle(host);
}

const hasStraightViews=()=>!installedRecord()?.version
  || compareTags('v'+installedRecord().version,'v1.86.1-beta.1')>=0;
const cameraYaw=rotation=>hasStraightViews()&&rotation%90!==0 ? (rotation+45)%360 : 35+rotation;

async function assertProfile(host,rotation,profile='iso'){
  await expect(stage(host)).toHaveAttribute('data-projection',profile);
  await expect(stage(host)).toHaveAttribute('data-rotation',String(rotation));
  expect(Number(await stage(host).getAttribute('data-yaw'))).toBe(profile==='iso'?cameraYaw(rotation):rotation);
  expect(Number(await stage(host).getAttribute('data-floor-scale-y'))).toBeCloseTo(profile==='iso'?Math.sin(40*Math.PI/180):1,8);
}

async function chooseDecor(page,host,id){
  const paths=plain(host,id), hit=paths.and(host.locator('.dfurniturehit')).first();
  const stroke=await hit.count()?hit:paths.first();
  await expect(stroke).toBeVisible();
  // Use a painted SVG stroke, not the potentially empty centre of a furniture
  // bounding box. This is geometry of the declared public decor element.
  const at=await stroke.evaluate(element=>{
    const length=element.getTotalLength(),matrix=element.getScreenCTM(),root=element.getRootNode();
    if(!matrix||!length)throw Error('decor has no painted path');
    for(let i=0;i<40;i++){
      const p=element.getPointAtLength(length*(i+.5)/40),screen=new DOMPoint(p.x,p.y).matrixTransform(matrix);
      const hit=root.elementFromPoint(screen.x,screen.y)?.closest('[data-hp="decor"]');
      if(hit?.getAttribute('data-id')===element.getAttribute('data-id'))return{x:screen.x,y:screen.y};
    }
    throw Error('decor has no unobscured native click target');
  });
  await page.mouse.click(at.x,at.y);
  await settle(host);
}

function detachWorkstation(host){
  // The retired hook may disappear from the contract mirror, but published
  // versions still expose its accessible name in the tray or Properties.
  return host.getByRole('button',{name:'Remove from desk',exact:true});
}

async function history(host,direction){
  const button=host.locator(direction==='undo'?HP.action('geometry-undo'):HP.action('geometry-redo')).first();
  await expect(button).toBeEnabled();await button.click();await settle(host);
}

for(const surface of ['panel','card'])test(`native 2.5D ${surface} uses all camera sides and a read-only Flat editor round-trip`,async({page},info)=>{
  test.setTimeout(180000);await page.setViewportSize({width:1480,height:1080});
  await installFurniture();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const writes=watchWrites(page);let dashboard;
  try{
    let host;
    if(surface==='panel')host=await openPlan(page,{space:FLOOR});
    else{
      const urlPath='e2e-native-25d-'+Date.now().toString(36);
      dashboard=await wsCall({type:'lovelace/dashboards/create',title:'Native 2.5D',url_path:urlPath,mode:'storage',show_in_sidebar:false,require_admin:false});
      await wsCall({type:'lovelace/config/save',url_path:urlPath,config:{views:[
        {title:'House Plan',path:'plan',type:'panel',cards:[{type:'custom:houseplan-card',floor:FLOOR,rotation:0}]},
      ]}});
      await page.goto('/'+urlPath+'/plan');host=card(page);await expectPlanDrawn(page,host);
      await expect(page.locator('hui-root')).toBeVisible();
    }
    await expect(stage(host)).toHaveAttribute('data-projection','flat');
    await enableVolume(host);
    expect(await page.locator('html').getAttribute('data-ui-lab-camera1451')).toBeNull();
    expect(new URL(page.url()).searchParams.has('view1451')).toBe(false);
    const angles=hasStraightViews()?[0,45,90,135,180,225,270,315]:[0,90,180,270];
    for(let i=0;i<angles.length&&await stage(host).getAttribute('data-rotation')!=='0';i++)await turn(host);
    const before=await pair(),writeCount=writes.length;
    for(const rotation of angles){
      await assertProfile(host,rotation);
      await expectVolume(host,ids);
      await evidence(info,page,`${surface}-volume-${cameraYaw(rotation)}`);
      await turn(host);
    }
    await assertProfile(host,0);
    await enterEditor(host,'decor');await assertProfile(host,0,'flat');
    await expect(host.locator('canvas[data-hp-plan-3d]')).toHaveCount(0);
    for(const id of ids){
      await expect(volume(host,id)).toHaveCount(0);
      await expect.poll(async()=>await catalogImage(host,id).isVisible()||await plain(host,id).first().isVisible(),
        {message:'flat editor paints the furniture top view'}).toBe(true);
    }
    await evidence(info,page,surface+'-editor-is-flat');
    await leaveEditor(host);await assertProfile(host,0);
    expect(await pair()).toEqual(before);
    expect(writes.slice(writeCount),'view turns and entering/leaving an unchanged editor never save the plan').toEqual([]);
    await page.reload();await expectPlanDrawn(page,host);
    if(surface==='panel')await selectSpace(host,FLOOR);
    await assertProfile(host,0);await expectVolume(host,ids);
    expect(await pair()).toEqual(before);expect(errors).toEqual([]);
    await info.attach('native-profile.json',{body:JSON.stringify({surface,productVersion:installedRecord()?.version,
      acceptedYaw:[35,125,215,305],viewWrites:writes.slice(writeCount),sameStoredPair:true},null,2),contentType:'application/json'});
  }finally{if(dashboard)await wsCall({type:'lovelace/dashboards/delete',dashboard_id:dashboard.id});}
});

for(const symbol of ['desk','desk_corner'])test(`native ${symbol} workstation preserves the saved pair across real HA reload`,async({page},info)=>{
  const evidencePrefix=symbol.replaceAll('_','-');
  test.setTimeout(180000);await page.setViewportSize({width:1480,height:1080});await installFurniture(symbol,true);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const writes=watchWrites(page);
  let host=await openPlan(page,{space:FLOOR});
  await enableVolume(host);
  await enterEditor(host,'decor');
  await chooseDecor(page,host,DESK);
  const before=await planConfig(),mounted=before.config,source=object(mounted,PC),writeCount=writes.length;
  expect(object(mounted,DESK)).toMatchObject({workstation:'mounted',workstation_tower_id:PC});
  expect(source.workstation).toBe('tower');
  const detach=detachWorkstation(host);
  // Gate on the installed contract, not the package version: dev retains the
  // previous beta's version until the next release preparation.
  const contract=installedContract();
  if (contract && !declaresValue(contract,'action@data-action','desktop-mount')) {
    const noComputerLinkCommand=async()=> {
      await expect(detach).toHaveCount(0);
      await expect(host.getByRole('button',{name:'Place on desk',exact:true})).toHaveCount(0);
    };
    await noComputerLinkCommand();
    await page.setViewportSize({width:840,height:1080});
    await settle(host);
    await noComputerLinkCommand();
    await page.setViewportSize({width:1480,height:1080});
    await settle(host);
    await leaveEditor(host);await page.reload();host=await openPlan(page,{space:FLOOR});
    await expectVolume(host,[DESK,PC]);
    expect((await planConfig()).config).toEqual(mounted);
    expect(writes.slice(writeCount).filter(write=>write.type==='houseplan/config/set')).toEqual([]);
    await evidence(info,page,evidencePrefix+'-after-reload');
    await enterEditor(host,'decor');await chooseDecor(page,host,DESK);
    await noComputerLinkCommand();
    expect((await planConfig()).config).toEqual(mounted);
    expect(errors).toEqual([]);
    return;
  }
  await expect(detach).toBeVisible();
  await detach.click();
  const free=await waitForConfig(c=>!object(c,DESK)?.workstation&&!object(c,PC)?.workstation,
    {message:'detaching both legacy roles is acknowledged by real HA'});
  const computer=object(free,PC);
  expect(computer.angle??0).toBe(source.angle??0);
  expect(computer.x).toBeCloseTo(source.x-source.w*3,7);
  expect(computer.y).toBeCloseTo(source.y,7);
  expect(computer.w).toBeCloseTo(source.w*4,7);
  expect(computer.h).toBeCloseTo(source.h,7);
  expect(free.spaces.filter(s=>s.id!==FLOOR)).toEqual(mounted.spaces.filter(s=>s.id!==FLOOR));
  expect(writes.slice(writeCount).filter(write=>write.type==='houseplan/config/set')).toHaveLength(1);
  if(before.scene_heights_api===1)await expect(detach).toHaveCount(0);
  await evidence(info,page,evidencePrefix+'-detached');
  await history(host,'undo');await waitForConfig(c=>isDeepStrictEqual(c,mounted),{message:'one Undo restores both legacy roles and geometry'});
  await history(host,'redo');await waitForConfig(c=>isDeepStrictEqual(c,free),{message:'one Redo restores both standalone records'});
  await history(host,'undo');await waitForConfig(c=>isDeepStrictEqual(c,mounted),{message:'the stored pair is ready for reload'});
  await leaveEditor(host);await page.reload();host=await openPlan(page,{space:FLOOR});
  await expectVolume(host,[DESK,PC]);
  expect((await planConfig()).config).toEqual(mounted);
  await evidence(info,page,evidencePrefix+'-after-reload');
  await enterEditor(host,'decor');await chooseDecor(page,host,DESK);
  await expect(detach).toBeVisible();
  await detach.click();
  await waitForConfig(c=>!object(c,DESK)?.workstation&&!object(c,PC)?.workstation,
    {message:'detach is persisted after reload'});
  await history(host,'undo');await waitForConfig(c=>isDeepStrictEqual(c,mounted),{message:'detach Undo restores the saved linked pair'});
  const current=await planConfig();
  await expect(wsCall({type:'houseplan/config/set',config:current.config,expected_rev:current.rev,
    furniture_workstation_api:1,opening_features_api:1},'viewer')).rejects.toThrow(/unauthorized|permission|forbidden/i);
  expect((await planConfig()).config).toEqual(mounted);expect(errors).toEqual([]);
  await evidence(info,page,evidencePrefix+'-detachment-undone');
});
