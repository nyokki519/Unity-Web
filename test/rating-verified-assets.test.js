import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const manifest=JSON.parse(readFileSync(new URL('../data/rating-verified-assets.json',import.meta.url)));

test('museum artwork files are locally served, rights verified and content addressed',()=>{
 assert.equal(manifest.schemaVersion,2);
 assert.deepEqual(new Set(manifest.assets.map(asset=>asset.sourceInstitution)),new Set(['The Metropolitan Museum of Art','Rijksmuseum, Amsterdam']));
 for(const asset of manifest.assets){
  if(asset.sourceInstitution==='The Metropolitan Museum of Art'){
   assert.equal(asset.filePageUrl,`https://www.metmuseum.org/art/collection/search/${asset.objectId}`);
   assert.ok(asset.directUrl.startsWith(`https://collectionapi.metmuseum.org/api/collection/v1/iiif/${asset.objectId}/`));
   assert.equal(asset.license,'CC0 (The Met Open Access)');
   assert.equal(asset.licenseUrl,'https://www.metmuseum.org/policies/image-resources');
  }else{
   assert.match(asset.filePageUrl,/^https:\/\/www\.rijksmuseum\.nl\/en\/collection\/object\//);
   assert.match(asset.directUrl,/^https:\/\/iiif\.micr\.io\//);
   assert.match(asset.accession,/^SK-A-\d+$/);
   assert.equal(asset.license,'Public Domain Mark 1.0 (Rijksmuseum)');
   assert.equal(asset.licenseUrl,'https://creativecommons.org/publicdomain/mark/1.0/deed.en');
  }
  assert.equal(asset.sourceRecord.isPublicDomain,true);
  assert.equal(asset.sourceRecord.artistDisplayName,asset.creator);
  assert.equal(asset.sourceRecord.accessionNumber,asset.accession);
  assert.match(asset.accessed,/^\d{4}-\d{2}-\d{2}$/);
  assert.match(asset.sourceSha256,/^[0-9a-f]{64}$/);
  assert.ok(asset.width>=550&&asset.height>=550&&Math.max(asset.width,asset.height)>=900);
  assert.equal(Math.max(asset.preview.width,asset.preview.height),640);
  assert.ok(Math.abs(asset.width/asset.height-asset.preview.width/asset.preview.height)<.006);
  assert.ok(asset.preview.bytes<asset.bytes);
  for(const image of [asset,asset.preview]){
   assert.equal(image.localAsset,`/rating/verified/${image.sha256.slice(0,20)}.webp`);
   const bytes=readFileSync(new URL(`../public${image.localAsset}`,import.meta.url));
   assert.equal(bytes.toString('ascii',0,4),'RIFF');
   assert.equal(bytes.toString('ascii',8,12),'WEBP');
   assert.equal(bytes.length,image.bytes);
   assert.equal(createHash('sha256').update(bytes).digest('hex'),image.sha256);
   const formatChunks=[];
   for(let offset=12;offset+8<=bytes.length;){
    formatChunks.push(bytes.toString('ascii',offset,offset+4));
    const length=bytes.readUInt32LE(offset+4);
    offset+=8+length+(length&1);
   }
   assert.ok(!formatChunks.includes('EXIF')&&!formatChunks.includes('XMP '),'answer images omit descriptive metadata');
  }
 }
});
