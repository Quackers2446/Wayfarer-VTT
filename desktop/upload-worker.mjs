// Takes the installers in pieces and puts them in R2. release.mjs deploys this, uses it and deletes it again.
export default {
  async fetch(request,env){
    if(request.headers.get('x-upload-token')!==env.TOKEN)return new Response('Not allowed',{status:403});
    const url=new URL(request.url),key=url.pathname.slice(1),action=url.searchParams.get('action');
    if(action==='size')return Response.json({size:(await env.BUCKET.head(key))?.size??null});
    if(action==='create'){
      const upload=await env.BUCKET.createMultipartUpload(key,{httpMetadata:{contentType:'application/octet-stream',contentDisposition:'attachment; filename="'+key+'"'}});
      return Response.json({uploadId:upload.uploadId});
    }
    const upload=env.BUCKET.resumeMultipartUpload(key,url.searchParams.get('uploadId'));
    if(action==='part')return Response.json(await upload.uploadPart(Number(url.searchParams.get('part')),request.body));
    if(action==='complete')return Response.json({size:(await upload.complete(await request.json())).size});
    return new Response('Unknown action',{status:400});
  }
};
