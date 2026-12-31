// Find source references in parsed YAML, including arrays and unquoted scalars.
// Unicode hyphen variants are normalised to the canonical ASCII source ID.
const HYPHEN_VARIANTS = /[\u2010\u2011\u2012\u2013]/g;
export function canonicalizeSourceReference(value) {
  if (typeof value !== 'string') return value;
  return value.replace(HYPHEN_VARIANTS, '-');
}
export function isCanonicalSourceReference(value) {
  const canonical=canonicalizeSourceReference(value); return /^SRC-[A-Za-z0-9-]+$/.test(canonical)&&!/-SRC-/.test(canonical);
}
export function sourceReferences(value, path='$', result=[]) {
  if(Array.isArray(value)){value.forEach((v,i)=>sourceReferences(v,`${path}[${i}]`,result));return result;}
  if(value&&typeof value==='object'){
    for(const [key,child]of Object.entries(value)){
      if(typeof child==='string'&&isCanonicalSourceReference(child))result.push({value:canonicalizeSourceReference(child),path:`${path}.${key}`,alias:/alias/.test(key)});
      else if(Array.isArray(child)&&/sources?|source_ids?|source_aliases/.test(key))child.forEach((v,i)=>{
        if(typeof v==='string'&&isCanonicalSourceReference(v))result.push({value:canonicalizeSourceReference(v),path:`${path}.${key}[${i}]`,alias:/alias/.test(key)});
        else sourceReferences(v,`${path}.${key}[${i}]`,result);
      });
      else sourceReferences(child,`${path}.${key}`,result);
    }
  }
  return result;
}
