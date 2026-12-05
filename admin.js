import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';

const config = window.DONFEDREP_CONFIG || {};
const ready = Boolean(config.supabaseUrl && config.supabaseAnonKey &&
  !config.supabaseUrl.includes('YOUR_PROJECT') && !config.supabaseAnonKey.includes('YOUR_'));
const setupNotice = document.getElementById('setupNotice');
const authPanel = document.getElementById('authPanel');
const dashboard = document.getElementById('dashboard');
const loginFeedback = document.getElementById('loginFeedback');
const supabase = ready ? createClient(config.supabaseUrl, config.supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
}) : null;
let currentProfile = null;

function feedback(id, message, kind = '') {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = message;
  node.className = 'form-feedback' + (kind ? ' ' + kind : '');
}
function showError(error, id) {
  console.error(error);
  feedback(id, error?.message || 'Something went wrong. Please try again.', 'error');
}
function money(value) {
  return value == null ? 'Not stated' : new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(value);
}
function safe(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function can(roles) { return currentProfile && roles.includes(currentProfile.role); }

async function loadOverview() {
  const requestCountQuery = can(['admin','service_officer']) ? supabase.from('citizen_requests').select('id',{count:'exact',head:true}).not('status','in','(resolved,closed)') : Promise.resolve({count:null,error:null});
  const queries = await Promise.all([
    supabase.from('projects').select('id',{count:'exact',head:true}).in('status',['verified','published']),
    requestCountQuery,
    supabase.from('legislative_activities').select('id',{count:'exact',head:true}).eq('status','published'),
    supabase.from('kpi_assessments').select('result,assessed_at').order('assessed_at',{ascending:false}).limit(100)
  ]);
  for (const q of queries) if (q.error) throw q.error;
  document.getElementById('projectCount').textContent = queries[0].count ?? 0;
  document.getElementById('requestCount').textContent = can(['admin','service_officer']) ? (queries[1].count ?? 0) : 'Restricted';
  document.getElementById('legislativeCount').textContent = queries[2].count ?? 0;
  const latest = new Map();
  for (const row of queries[3].data || []) if (!latest.has(row.result)) latest.set(row.result,0);
  const latestAssessmentTime = (queries[3].data || [])[0]?.assessed_at;
  const latestRows = (queries[3].data || []).filter(x => x.assessed_at === latestAssessmentTime);
  document.getElementById('passCount').textContent = latestRows.filter(x=>x.result==='PASS').length;
}
async function loadProjects() {
  const {data,error}=await supabase.from('projects').select('id,title,location,budget,stage,status,created_at').order('created_at',{ascending:false}).limit(12);
  if(error) throw error;
  const host=document.getElementById('projectsList');
  host.innerHTML = data?.length ? data.map(p=>`<article class="record-item"><b>${safe(p.title)}</b><small>${safe(p.location)} · ${money(p.budget)} · ${safe(p.stage)}</small><span class="record-status ${p.status==='rejected'?'fail':p.status==='draft'?'pending':''}">${safe(p.status.replaceAll('_',' ').toUpperCase())}</span>${can(['admin','researcher']) && p.status!=='published' && p.status!=='rejected' ? `<button class="table-action publish-project" data-id="${p.id}" style="margin-left:10px">Verify & publish</button>` : ''}</article>`).join('') : '<p>No project records yet.</p>';
  host.querySelectorAll('.publish-project').forEach(btn=>btn.addEventListener('click',()=>publishProject(btn.dataset.id,btn)));
}
async function publishProject(id,button) {
  const confirmPublish=window.confirm('Have you checked the source and supporting evidence? This will mark the project and its submitted evidence as verified and publish them publicly.');
  if(!confirmPublish) return;
  button.disabled=true;
  try {
    const {data:evidence,error:evidenceError}=await supabase.from('project_evidence').select('id').eq('project_id',id);
    if(evidenceError) throw evidenceError;
    if(!evidence?.length) throw new Error('Add at least one evidence source before publishing this project.');
    const verifier=(await supabase.auth.getUser()).data.user.id;
    const {error:evError}=await supabase.from('project_evidence').update({verified:true,is_public:true,verified_by:verifier,verified_at:new Date().toISOString()}).eq('project_id',id);
    if(evError) throw evError;
    const {error}=await supabase.from('projects').update({status:'published',published_at:new Date().toISOString()}).eq('id',id);
    if(error) throw error;
    await refreshDashboard();
  } catch(e) { window.alert(e.message || 'Could not publish project.'); button.disabled=false; }
}

async function loadLegislative() {
  const {data,error}=await supabase.from('legislative_activities').select('id,title,activity_type,activity_date,source_url,status').order('created_at',{ascending:false}).limit(12);
  if(error) throw error;
  const host=document.getElementById('legislativeList');
  host.innerHTML=data?.length?data.map(r=>{
    const item=document.createElement('article');item.className='record-item';
    const title=document.createElement('b');title.textContent=r.title;item.append(title);
    const meta=document.createElement('small');meta.textContent=r.activity_type.replaceAll('_',' ')+' · '+(r.activity_date||'Date not supplied')+' · '+(r.source_url||'No source URL');item.append(meta);
    const status=document.createElement('span');status.className='record-status '+(r.status==='draft'?'pending':'');status.textContent=r.status.toUpperCase();item.append(status);
    if(can(['admin','researcher','publisher'])&&r.status!=='published'&&r.source_url){const button=document.createElement('button');button.className='table-action';button.textContent='Verify & publish';button.addEventListener('click',async()=>{if(!window.confirm('Have you verified that the linked source supports this activity?'))return;button.disabled=true;const result=await supabase.from('legislative_activities').update({status:'published',published_at:new Date().toISOString()}).eq('id',r.id);if(result.error){window.alert(result.error.message);button.disabled=false;}else await refreshDashboard();});item.append(button);}
    return item.outerHTML;
  }).join(''):'<p>No activity records yet.</p>';
}

async function loadRequests() {
  const host=document.getElementById('requestsTable');
  if(!can(['admin','service_officer'])){host.innerHTML='<tr><td colspan="5">Your role does not have access to citizen case details.</td></tr>';return;}
  const {data,error}=await supabase.from('citizen_requests').select('id,full_name,contact,category,title,status,created_at').order('created_at',{ascending:false}).limit(30);
  if(error) throw error;
  host.innerHTML=data?.length?data.map(r=>`<tr><td><b>${safe(r.title)}</b><br><small>${safe(r.full_name)} · ${safe(r.contact)}</small></td><td>${safe(r.category)}</td><td>${new Date(r.created_at).toLocaleDateString()}</td><td><span class="record-status ${r.status==='resolved'?'':'pending'}">${safe(r.status.toUpperCase())}</span></td><td><select aria-label="Change request status" data-id="${r.id}" class="request-status"><option value="new" ${r.status==='new'?'selected':''}>New</option><option value="acknowledged" ${r.status==='acknowledged'?'selected':''}>Acknowledged</option><option value="in_progress" ${r.status==='in_progress'?'selected':''}>In progress</option><option value="resolved" ${r.status==='resolved'?'selected':''}>Resolved</option><option value="referred" ${r.status==='referred'?'selected':''}>Referred</option><option value="closed" ${r.status==='closed'?'selected':''}>Closed</option></select> <button class="table-action save-request" data-id="${r.id}">Save</button></td></tr>`).join(''):'<tr><td colspan="5">No requests received yet.</td></tr>';
  host.querySelectorAll('.save-request').forEach(btn=>btn.addEventListener('click',()=>updateRequest(btn.dataset.id,btn)));
}
async function updateRequest(id,button) {
  const select=document.querySelector(`.request-status[data-id="${id}"]`);
  button.disabled=true;
  const {error}=await supabase.from('citizen_requests').update({status:select.value}).eq('id',id);
  if(error){showError(error,'loginFeedback');button.disabled=false;return;}
  await refreshDashboard();
}
async function loadAssessments() {
  const {data,error}=await supabase.from('kpi_assessments').select('id,result,actual_value,target_value,explanation,assessed_at,kpi_rules(name,period_label)').order('assessed_at',{ascending:false}).limit(12);
  if(error) throw error;
  const host=document.getElementById('assessmentsList');
  host.innerHTML=data?.length?data.map(a=>`<article class="record-item"><b>${safe(a.kpi_rules?.name || 'Assessment')}</b><small>${safe(a.explanation)}</small><span class="record-status ${a.result==='FAIL'?'fail':a.result==='NOT_ASSESSED'?'pending':''}">${safe(a.result)} · ${new Date(a.assessed_at).toLocaleString()}</span></article>`).join(''):'<p>No assessments have been run yet.</p>';
}
async function refreshDashboard() {
  try { await Promise.all([loadOverview(),loadProjects(),loadLegislative(),loadRequests(),loadAssessments()]); }
  catch(e) { showError(e,'loginFeedback'); }
}
async function onSession(session) {
  if(!session){currentProfile=null;dashboard.classList.add('hidden');authPanel.classList.remove('hidden');document.getElementById('signOutButton').classList.add('hidden');return;}
  const {data,error}=await supabase.from('staff_profiles').select('full_name,role').eq('user_id',session.user.id).single();
  if(error || !data){await supabase.auth.signOut();feedback('loginFeedback','Your staff profile is not configured. Contact the system administrator.','error');return;}
  currentProfile=data;
  document.getElementById('roleLabel').textContent=data.role.replaceAll('_',' ').toUpperCase();
  authPanel.classList.add('hidden');dashboard.classList.remove('hidden');document.getElementById('signOutButton').classList.remove('hidden');
  document.getElementById('projectForm').classList.toggle('hidden',!can(['admin','researcher']));
  document.getElementById('legislativeForm').classList.toggle('hidden',!can(['admin','researcher','publisher']));
  document.getElementById('ruleForm').classList.toggle('hidden',!can(['admin']));
  document.getElementById('runAssessments').classList.toggle('hidden',!can(['admin','researcher']));
  await refreshDashboard();
}
if(!ready){setupNotice.classList.remove('hidden');authPanel.classList.add('hidden');}
else {
  setupNotice.classList.add('hidden');
  supabase.auth.getSession().then(({data})=>onSession(data.session));
  supabase.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>onSession(session),0);});
}
document.getElementById('loginForm')?.addEventListener('submit',async e=>{
  e.preventDefault();if(!supabase)return;
  const form=new FormData(e.currentTarget);feedback('loginFeedback','Signing in…');
  const {error}=await supabase.auth.signInWithPassword({email:form.get('email'),password:form.get('password')});
  if(error)showError(error,'loginFeedback');
});
document.getElementById('signOutButton')?.addEventListener('click',()=>supabase?.auth.signOut());
document.getElementById('projectForm')?.addEventListener('submit',async e=>{
  e.preventDefault();if(!can(['admin','researcher']))return;
  const f=new FormData(e.currentTarget);const source=String(f.get('source_url')||'').trim();
  feedback('projectFeedback','Saving project…');
  try{
    const {data,error}=await supabase.from('projects').insert({title:f.get('title'),location:f.get('location'),description:f.get('description'),budget:f.get('budget')?Number(f.get('budget')):null,stage:f.get('stage'),status:'under_verification',created_by:(await supabase.auth.getUser()).data.user.id}).select('id').single();
    if(error)throw error;
    if(source){const {error:evError}=await supabase.from('project_evidence').insert({project_id:data.id,title:'Initial project source',source_url:source,source_type:'official_record',notes:'Submitted with the project record. Verification is pending.',submitted_by:(await supabase.auth.getUser()).data.user.id});if(evError)throw evError;}
    e.currentTarget.reset();feedback('projectFeedback','Project saved for verification. It is not public until an authorised team member verifies its evidence.','success');await refreshDashboard();
  }catch(err){showError(err,'projectFeedback');}
});
document.getElementById('ruleForm')?.addEventListener('submit',async e=>{
  e.preventDefault();if(!can(['admin']))return;
  const f=new FormData(e.currentTarget);feedback('ruleFeedback','Saving rule…');
  const {error}=await supabase.from('kpi_rules').insert({name:f.get('metric_key').replaceAll('_',' '),metric_key:f.get('metric_key'),operator:f.get('operator'),target_value:Number(f.get('target_value')),period_label:f.get('period_label'),period_start:f.get('period_start')||null,period_end:f.get('period_end')||null,created_by:(await supabase.auth.getUser()).data.user.id,is_active:true,is_public:true});
  if(error){showError(error,'ruleFeedback');return;}
  e.currentTarget.reset();feedback('ruleFeedback','Rule saved. Run assessments to calculate PASS or FAIL from database records.','success');await refreshDashboard();
});
document.getElementById('runAssessments')?.addEventListener('click',async()=>{
  const btn=document.getElementById('runAssessments');btn.disabled=true;feedback('ruleFeedback','Running assessments…');
  const {error}=await supabase.rpc('assess_all_kpi_rules');
  if(error)showError(error,'ruleFeedback');else{feedback('ruleFeedback','Assessments completed. Each result is stored with its measurement and timestamp.','success');await refreshDashboard();}
  btn.disabled=false;
});
document.getElementById('refreshRequests')?.addEventListener('click',()=>loadRequests().catch(e=>showError(e,'loginFeedback')));
document.getElementById('adminThemeToggle')?.addEventListener('click',()=>document.body.classList.toggle('dark'));

document.getElementById('legislativeForm')?.addEventListener('submit',async e=>{
  e.preventDefault();if(!can(['admin','researcher','publisher']))return;
  const f=new FormData(e.currentTarget);feedback('legislativeFeedback','Saving activity…');
  const {error}=await supabase.from('legislative_activities').insert({title:f.get('title'),activity_type:f.get('activity_type'),description:f.get('description'),activity_date:f.get('activity_date')||null,source_url:f.get('source_url')||null,status:'draft',created_by:(await supabase.auth.getUser()).data.user.id});
  if(error){showError(error,'legislativeFeedback');return;}
  e.currentTarget.reset();feedback('legislativeFeedback','Activity saved as draft. Verify the linked source before publishing.','success');await refreshDashboard();
});
