const menu=document.getElementById("menuToggle");const nav=document.getElementById("mainNav");menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",String(open));});nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{nav.classList.remove("open");menu?.setAttribute("aria-expanded","false");}));const theme=document.getElementById("themeToggle");theme?.addEventListener("click",()=>{document.body.classList.toggle("dark");theme.setAttribute("aria-label",document.body.classList.contains("dark")?"Switch to light theme":"Switch to dark theme");});document.getElementById("year").textContent=new Date().getFullYear();


async function loadPublicProjects(){
  const config=window.DONFEDREP_CONFIG||{};
  if(!config.supabaseUrl||!config.supabaseAnonKey||config.supabaseUrl.includes('YOUR_PROJECT')||config.supabaseAnonKey.includes('YOUR_'))return;
  const host=document.getElementById('publicProjectRegister');if(!host)return;
  try{
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    const client=createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await client.from('projects').select('id,title,description,location,budget,stage,published_at').eq('status','published').order('published_at',{ascending:false}).limit(8);
    if(error)throw error;
    if(!data?.length)return;
    const {data:evidence,error:evidenceError}=await client.from('project_evidence').select('project_id,title,source_url').eq('verified',true).eq('is_public',true).in('project_id',data.map(p=>p.id));
    if(evidenceError)throw evidenceError;
    const evidenceByProject=new Map();
    (evidence||[]).forEach(item=>{const list=evidenceByProject.get(item.project_id)||[];list.push(item);evidenceByProject.set(item.project_id,list);});
    host.classList.add('register-populated');host.replaceChildren();
    data.forEach(p=>{
      const card=document.createElement('article');card.className='public-project-card';
      const badge=document.createElement('span');badge.className='status-pill';badge.textContent='VERIFIED PUBLIC RECORD';card.append(badge);
      const title=document.createElement('h3');title.textContent=p.title;card.append(title);
      const description=document.createElement('p');description.textContent=p.description;card.append(description);
      const meta=document.createElement('div');meta.className='project-meta';
      [['⌖ ',p.location],['₦ ',p.budget==null?'Not stated':new Intl.NumberFormat('en-NG').format(p.budget)],[ '',p.stage.replaceAll('_',' ').toUpperCase()]].forEach(pair=>{const span=document.createElement('span');span.textContent=pair[0]+pair[1];meta.append(span);});
      card.append(meta);
      const sources=evidenceByProject.get(p.id)||[];
      if(sources.length){const evidenceBox=document.createElement('div');evidenceBox.className='project-evidence-links';const label=document.createElement('b');label.textContent='Supporting evidence';evidenceBox.append(label);sources.forEach(source=>{try{const url=new URL(source.source_url);if(!['https:','http:'].includes(url.protocol))return;const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=source.title+' ↗';evidenceBox.append(link);}catch(_){}});card.append(evidenceBox);}
      host.append(card);
    });
  }catch(error){console.error('Could not load public project register',error);}
}
loadPublicProjects();


async function loadPublicUpdates(){
  const config=window.DONFEDREP_CONFIG||{};
  if(!config.supabaseUrl||!config.supabaseAnonKey||config.supabaseUrl.includes('YOUR_PROJECT')||config.supabaseAnonKey.includes('YOUR_'))return;
  const host=document.getElementById('publicUpdates');if(!host)return;
  try{
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    const client=createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await client.from('legislative_activities').select('id,title,description,activity_type,activity_date,source_url,published_at').eq('status','published').order('published_at',{ascending:false}).limit(5);
    if(error)throw error;if(!data?.length)return;
    host.innerHTML='<div class="update-label">VERIFIED PUBLIC RECORDS</div>';
    data.forEach(r=>{
      const article=document.createElement('article');article.className='public-update-item';
      const badge=document.createElement('span');badge.className='status-pill';badge.textContent='PUBLISHED · '+r.activity_type.replaceAll('_',' ').toUpperCase();article.append(badge);
      const title=document.createElement('h3');title.textContent=r.title;article.append(title);
      const desc=document.createElement('p');desc.textContent=r.description;article.append(desc);
      const meta=document.createElement('small');meta.textContent=r.activity_date||'Date not supplied';
      if(r.source_url){try{const url=new URL(r.source_url);if(['https:','http:'].includes(url.protocol)){const link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=' · View source ↗';meta.append(link);}}catch(_){}}
      article.append(meta);host.append(article);
    });
  }catch(error){console.error('Could not load public activity feed',error);}
}
loadPublicUpdates();

const requestForm=document.getElementById('publicRequestForm');
requestForm?.addEventListener('submit',async event=>{
  event.preventDefault();
  const feedback=document.getElementById('publicRequestFeedback');
  const button=requestForm.querySelector('button[type="submit"]');
  const config=window.DONFEDREP_CONFIG||{};
  if(!config.supabaseUrl||!config.supabaseAnonKey||config.supabaseUrl.includes('YOUR_PROJECT')||config.supabaseAnonKey.includes('YOUR_')){
    feedback.textContent='The request portal is not connected yet. Please try again after the service is activated.';
    feedback.className='form-feedback error';return;
  }
  button.disabled=true;button.textContent='Submitting…';feedback.textContent='Sending your request securely…';feedback.className='form-feedback';
  try{
    const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.120.0');
    const client=createClient(config.supabaseUrl,config.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const values=new FormData(requestForm);
    const {error}=await client.from('citizen_requests').insert({
      full_name:String(values.get('full_name')).trim(),
      contact:String(values.get('contact')).trim(),
      category:String(values.get('category')),
      title:String(values.get('title')).trim(),
      message:String(values.get('message')).trim()
    });
    if(error)throw error;
    requestForm.reset();feedback.textContent='Your request has been received. Please keep your contact channel available for a response.';feedback.className='form-feedback success';
  }catch(error){console.error(error);feedback.textContent='We could not submit your request. Please try again later.';feedback.className='form-feedback error';}
  finally{button.disabled=false;button.innerHTML='Submit request <span>↗</span>';}
});
