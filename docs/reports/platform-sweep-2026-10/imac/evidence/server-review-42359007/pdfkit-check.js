ObjC.import('Foundation'); ObjC.import('AppKit'); ObjC.import('PDFKit');
function run(args){
 var results=[];
 args.forEach(function(p){
  var doc=$.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath($(p)));
  if(!doc) throw Error('PDFKit refused '+p);
  var page=doc.pageAtIndex(0);
  var img=page.thumbnailOfSizeForBox($.NSMakeSize(100,100),$.kPDFDisplayBoxMediaBox);
  var rep=$.NSBitmapImageRep.alloc.initWithData(img.TIFFRepresentation);
  rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG,$({})).writeToFileAtomically($(p+'.png'),true);
  results.push({file:p.split('/').pop(),pageCount:Number(doc.pageCount),encrypted:Boolean(doc.isEncrypted),rendered:true});
 });
 return JSON.stringify(results);
}
