// Pure provenance and licensing audit over generated source navigation.
import { countNavigation } from './provenance-counts.mjs';

const arr=v=>Array.isArray(v)?v:[];
const non=v=>v!=null&&(typeof v==='string'?v.trim().length>0:Array.isArray(v)?v.length>0:typeof v==='object'?Object.keys(v).length>0:true);
const undetermined=v=>typeof v==='string'&&/(unknown|unestablished|not[- ]established|not[- ]determined|n\/a)/i.test(v);
const known=v=>non(v)&&!undetermined(v);
const vals=(m,r)=>Object.entries(m||{}).filter(([k])=>r.test(k)).map(([,v])=>v);
const has=(m,r)=>vals(m,r).some(non);
const status=(m,r)=>{const v=vals(m,r);return !v.some(non)?'MISSING':v.some(known)?'KNOWN':'UNKNOWN';};
const retrieved=(m)=>non(m.retrieved)||non(m.accessed)||arr(m.dated_extractions).some(x=>non(x?.retrieved));
const located=(s,m)=>arr(s.external_links).some(l=>l.status==='REGISTERED-NOT-LIVE-CHECKED')||arr(s.local_links).some(l=>l.status==='PRESENT')||non(m.doi);
const creatorValues=m=>[...arr(m.authors),m.author].filter(non);
const publicationValues=m=>[m.year,m.publication_date,m.date,m.published].filter(non);
const FIELD_DESCRIPTIONS={title:'Registry or navigation title.',creators:'Non-empty authors array, singular author field, or organization field.',publication_date:'Non-empty year, publication_date, date, or published field.',source_type:'Registry or navigation source type.',locator:'Registered external link, present local link, or DOI metadata.',retrieval_or_access_date:'Retrieved field, accessed field, or retrieved date in dated_extractions.',licence_metadata:'Licence metadata presence only; presence is not rights determination or permission.',redistribution_rights_metadata:'Redistribution-rights metadata presence only; presence is not rights determination or permission.',version_or_edition:'Version, edition, or release metadata presence.'};
const FIELDS=[
 ['title',(s,m)=>non(m.title??s.title)],
 ['creators',(_s,m)=>creatorValues(m).length>0||non(m.organization)],
 ['publication_date',(_s,m)=>publicationValues(m).length>0],
 ['source_type',(s,m)=>non(m.source_type??s.source_type)],
 ['locator',(s,m)=>located(s,m)],
 ['retrieval_or_access_date',(_s,m)=>retrieved(m)],
 ['licence_metadata',(_s,m)=>has(m,/licen[cs]e/i)],
 ['redistribution_rights_metadata',(_s,m)=>has(m,/right|redistribut|reuse|permission/i)],
 ['version_or_edition',(_s,m)=>has(m,/version|edition|release/i)],
];
const normDoi=v=>non(v)?String(v).trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase():null;
const normTitle=v=>non(v)?String(v).trim().replace(/\s+/g,' ').toLowerCase():null;
function band(met,lic,rights){return met===FIELDS.length&&lic==='KNOWN'&&rights==='KNOWN'?'COMPLETE':met>=5?'PARTIAL':'MINIMAL';}

export function auditProvenance(nav,{sourceNavigationPath='data/indexes/source-navigation.json'}={}){
 if(!nav||typeof nav!=='object')throw new Error('source-navigation report is required');
 const counts=countNavigation(nav);
 const sources=arr(nav.sources), unresolved=arr(nav.unresolved_references), missingLocal=arr(nav.missing_local_targets), issues=arr(nav.issues);
 const fieldCounts={}, missingByField={}, bands={COMPLETE:0,PARTIAL:0,MINIMAL:0}, licCounts={KNOWN:0,UNKNOWN:0,MISSING:0}, rightsCounts={KNOWN:0,UNKNOWN:0,MISSING:0}, verCounts={KNOWN:0,UNKNOWN:0,MISSING:0};
 for(const [id]of FIELDS){fieldCounts[id]=0;missingByField[id]=[];}
 const reports=[], doiMap=new Map(), titleMap=new Map();
 for(const s of sources){
  const m=s.registry_metadata||{}, fields={}, missing=[];
  for(const [id,test]of FIELDS){const ok=!!test(s,m);fields[id]=ok;if(ok)fieldCounts[id]++;else{missingByField[id].push(s.source_id);missing.push(id);}}
  const lic=status(m,/licen[cs]e/i), rights=status(m,/right|redistribut|reuse|permission/i), ver=status(m,/version|edition|release/i);
  licCounts[lic]++;rightsCounts[rights]++;verCounts[ver]++;
  const met=Object.values(fields).filter(Boolean).length, b=band(met,lic,rights); bands[b]++;
  const invalid=arr(s.external_links).filter(l=>['INVALID-URL','INVALID-DOI'].includes(l.status)).map(l=>({field_path:l.field_path,url:l.url,status:l.status}));
  const localProblems=arr(s.local_links).filter(l=>['MISSING','OUTSIDE-REPOSITORY'].includes(l.status)).map(l=>({field_path:l.field_path,path:l.path,status:l.status}));
  reports.push({source_id:s.source_id,title:s.title??m.title??null,source_type:s.source_type??m.source_type??null,year:s.year??m.year??null,usage_count:counts.usage.get(s.source_id).count,usage_group_count:counts.usage.get(s.source_id).groups,fields,fields_met:met,fields_total:FIELDS.length,missing_fields:missing,completeness_percent:Math.round(met/FIELDS.length*100),provenance_band:b,licence_status:lic,redistribution_rights_status:rights,version_status:ver,licence_metadata_present:lic!=='MISSING',licence_determined:lic==='KNOWN',redistribution_rights_metadata_present:rights!=='MISSING',redistribution_rights_determined:rights==='KNOWN',has_known_licence:lic==='KNOWN',has_known_redistribution_rights:rights==='KNOWN',permission_assessment:'NOT_ASSESSED',invalid_links:invalid,local_target_problems:localProblems,unretrieved_dated_extractions:arr(m.dated_extractions).filter(x=>!non(x?.retrieved)).length,has_unresolved_references:unresolved.some(r=>r.source_id===s.source_id)});
  const d=normDoi(m.doi); if(d){if(!doiMap.has(d))doiMap.set(d,[]);doiMap.get(d).push({source_id:s.source_id,same_work_as:m.same_work_as??null,scope_note:m.scope_note??null});}
  const t=normTitle(m.title??s.title); if(t){if(!titleMap.has(t))titleMap.set(t,[]);titleMap.get(t).push(s.source_id);}
 }
 const duplicateDois=[...doiMap].filter(([,g])=>g.length>1).map(([d,g])=>({normalized_doi:d,source_ids:g.map(x=>x.source_id).sort(),justification_present_for_all_but_one:g.filter(x=>non(x.same_work_as)&&non(x.scope_note)).length>=g.length-1,entries:g}));
 const duplicateTitles=[...titleMap].filter(([,ids])=>new Set(ids).size>1).map(([t,ids])=>({normalized_title:t,source_ids:[...new Set(ids)].sort()}));
 const invalidLinks=reports.flatMap(s=>s.invalid_links.map(l=>({source_id:s.source_id,...l})));
  const localProblems=reports.flatMap(s=>s.local_target_problems.map(l=>({source_id:s.source_id,...l})));
  const unresolvedBy=counts.bySourceId;
  const cited=reports.filter(s=>s.usage_count>0).length;
  const mk=pred=>reports.filter(pred).map(s=>s.source_id);
  const summary={registered_sources:reports.length,cited_sources:cited,uncited_sources:reports.length-cited,total_usage_occurrences:counts.total,total_usage_groups:counts.groups,sources_with_licence_metadata_present:reports.filter(s=>s.licence_metadata_present).length,sources_with_licence_determined:licCounts.KNOWN,sources_with_licence_undetermined:licCounts.UNKNOWN,sources_with_redistribution_rights_metadata_present:reports.filter(s=>s.redistribution_rights_metadata_present).length,sources_with_redistribution_rights_determined:rightsCounts.KNOWN,sources_with_redistribution_rights_undetermined:rightsCounts.UNKNOWN,permission_inferred:false,complete_provenance_band:bands.COMPLETE,partial_provenance_band:bands.PARTIAL,minimal_provenance_band:bands.MINIMAL,sources_with_complete_required_fields:reports.filter(s=>s.fields_met===FIELDS.length).length,sources_with_known_licence:licCounts.KNOWN,sources_with_unknown_licence_marker:licCounts.UNKNOWN,sources_missing_licence_metadata:licCounts.MISSING,sources_with_known_redistribution_rights:rightsCounts.KNOWN,sources_with_unknown_redistribution_rights_marker:rightsCounts.UNKNOWN,sources_missing_redistribution_rights_metadata:rightsCounts.MISSING,sources_with_known_version_or_edition:verCounts.KNOWN,sources_with_unknown_version_or_edition_marker:verCounts.UNKNOWN,sources_missing_version_or_edition:verCounts.MISSING,sources_missing_retrieval_or_access_date:missingByField.retrieval_or_access_date.length,sources_with_invalid_external_links:new Set(invalidLinks.map(l=>l.source_id)).size,sources_with_local_target_problems:new Set(localProblems.map(l=>l.source_id)).size,unresolved_source_ids:[...new Set(unresolved.map(s=>s.source_id))].sort(),unresolved_reference_occurrences:counts.unresolved.count,unresolved_reference_groups:counts.unresolved.groups,duplicate_doi_groups:duplicateDois.length,duplicate_doi_groups_without_complete_justification:duplicateDois.filter(g=>!g.justification_present_for_all_but_one).length,duplicate_title_groups:duplicateTitles.length,parse_issue_count:issues.length};
 return {schema_version:'1.0.0',generated_by:'scripts/audit-provenance.mjs',source_navigation_path:sourceNavigationPath,source_navigation_summary:nav.summary??null,scope:'Read-only provenance and licensing coverage audit over the generated source navigation report. Metadata coverage is reported; presence of a licence or rights field does not establish reuse permission or scientific accuracy. No scientific values or sources are admitted by this audit.',field_definitions:FIELDS.map(([id])=>({id,description:FIELD_DESCRIPTIONS[id]})),summary,field_coverage:Object.fromEntries(FIELDS.map(([id])=>[id,{sources_with_field:fieldCounts[id],sources_missing_field:missingByField[id].length,coverage_percent:reports.length?Math.round(fieldCounts[id]/reports.length*10000)/100:0,missing_source_ids:missingByField[id]}])),provenance_bands:bands,licence_status:{counts:licCounts,missing_source_ids:mk(s=>s.licence_status==='MISSING'),unknown_marker_source_ids:mk(s=>s.licence_status==='UNKNOWN')},redistribution_rights_status:{counts:rightsCounts,missing_source_ids:mk(s=>s.redistribution_rights_status==='MISSING'),unknown_marker_source_ids:mk(s=>s.redistribution_rights_status==='UNKNOWN')},version_or_edition_status:{counts:verCounts,missing_source_ids:mk(s=>s.version_status==='MISSING')},retrieval_date:{missing_source_ids:missingByField.retrieval_or_access_date},unresolved_references:{total_occurrences:counts.unresolved.count,total_groups:counts.unresolved.groups,by_source_id:unresolvedBy,occurrences:unresolved},missing_local_targets:missingLocal,local_target_problems:localProblems,invalid_external_links:invalidLinks,duplicate_dois:duplicateDois,duplicate_titles:duplicateTitles,parse_issues:issues,sources:reports,field_normalisation:{creators:['authors','author','organization'],publication_date:['year','publication_date','date','published'],licence_status:'MISSING|UNKNOWN|KNOWN; explicit undetermined markers never count as KNOWN',redistribution_rights_status:'MISSING|UNKNOWN|KNOWN; metadata presence is not rights determination or permission'},rights_assessment:{licence:{metadata_present:reports.filter(s=>s.licence_metadata_present).length,rights_determined:licCounts.KNOWN,undetermined:licCounts.UNKNOWN,missing:licCounts.MISSING},redistribution_rights:{metadata_present:reports.filter(s=>s.redistribution_rights_metadata_present).length,rights_determined:rightsCounts.KNOWN,undetermined:rightsCounts.UNKNOWN,missing:rightsCounts.MISSING},permission:'NOT_ASSESSED',note:'Metadata presence does not establish legal rights determination or permission; undetermined markers are never classified as known permission.'},limitations:['External links and DOIs are registered but were not live-checked by this audit.','A licence or rights metadata field may contain publisher-specific conditions that require legal review before reuse.','This audit does not validate scientific claims, values, uncertainty interpretation or source accuracy.','Absence of a field is reported as missing; it is not replaced with an invented source or value.']};
}
