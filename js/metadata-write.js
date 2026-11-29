// PNG text keys map form property names to common metadata names.
const pngMetadataFields = [
  ['author', 'Author'], ['title', 'Title'], ['description', 'Description'],
  ['copyright', 'Copyright'], ['date', 'Creation Time'],
  ['cameraMake', 'Camera Make'], ['cameraModel', 'Camera Model'],
  ['software', 'Software'], ['lens', 'Lens'], ['userComment', 'User Comment'],
  ['comment', 'Comment'], ['keywords', 'Keywords'], ['rights', 'Rights'],
  ['credit', 'Credit'], ['source', 'Source'], ['gpsLatitude', 'GPS Latitude'],
  ['gpsLongitude', 'GPS Longitude']
];

// Routes save and removal requests to the correct format-specific writer.
async function writeImageMetadata(file, metadata, removeAll, clearGps) {
  if (clearGps) {
    if (isType(file, 'jpeg')) return await clearJpegGps(file);
    if (isType(file, 'png')) return await clearPngGps(file);
    if (isType(file, 'webp')) return await clearWebpGps(file);
  }
  if (removeAll) {
    if (isType(file, 'jpeg')) return await removeJpegMetadata(file);
  }
  if (isType(file, 'jpeg')) return await saveJpeg(file, metadata);
  if (isType(file, 'png')) return await savePng(file, metadata, removeAll);
  if (isType(file, 'webp')) return await saveWebp(file, metadata, removeAll);
  throw new Error('Unsupported file type: ' + file.type);
}

function isType(file, format) {
  const name = file.name.toLowerCase();
  if (format === 'jpeg') return file.type === 'image/jpeg' || /\.jpe?g$/.test(name);
  if (format === 'png') return file.type === 'image/png' || /\.png$/.test(name);
  if (format === 'webp') return file.type === 'image/webp' || /\.webp$/.test(name);
  return false;
}

async function fileToDataUrl(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return 'data:image/jpeg;base64,' + btoa(binary);
}

async function removeJpegMetadata(file) {
  const dataUrl = await fileToDataUrl(file);
  const cleanUrl = piexif.remove(dataUrl);
  return dataUrlToBlob(cleanUrl, 'image/jpeg');
}

// Removes only GPS IFD values while retaining the other JPEG metadata blocks.
async function clearJpegGps(file) {
  const dataUrl = await fileToDataUrl(file);
  const exifData = piexif.load(dataUrl);
  exifData['GPS'] = {};
  delete exifData['0th'][piexif.ImageIFD.GPSTag];
  delete exifData['Exif'][piexif.ImageIFD.GPSTag];
  return dataUrlToBlob(piexif.insert(piexif.dump(exifData), dataUrl), 'image/jpeg');
}

async function saveJpeg(file, metadata) {
  const dataUrl = await fileToDataUrl(file);
  const exif = loadJpegExif(dataUrl);
  applyJpegMetadata(exif, metadata);
  const updatedUrl = piexif.insert(piexif.dump(exif), dataUrl);
  return dataUrlToBlob(updatedUrl, 'image/jpeg');
}

function loadJpegExif(dataUrl) {
  try {
    return piexif.load(dataUrl);
  } catch (error) {
    return { '0th': {}, 'Exif': {}, 'GPS': {}, 'Interop': {}, '1st': {}, thumbnail: null };
  }
}

function applyJpegMetadata(exif, metadata) {
  setJpegTag(exif['0th'], piexif.ImageIFD.Artist, metadata.author);
  setJpegByteTag(exif['0th'], piexif.ImageIFD.XPTitle, metadata.title);
  setJpegTag(exif['0th'], piexif.ImageIFD.ImageDescription, metadata.description);
  setJpegTag(exif['0th'], piexif.ImageIFD.Copyright, metadata.copyright);
  setJpegTag(exif['0th'], piexif.ImageIFD.Make, metadata.cameraMake);
  setJpegTag(exif['0th'], piexif.ImageIFD.Model, metadata.cameraModel);
  setJpegTag(exif['0th'], piexif.ImageIFD.Software, metadata.software);
  setJpegTag(exif['0th'], piexif.ImageIFD.DateTime, metadata.date);
  setJpegTag(exif['0th'], 40094, metadata.keywords);
  setJpegTag(exif['Exif'], piexif.ExifIFD.DateTimeOriginal, metadata.date);
  setJpegTag(exif['Exif'], piexif.ExifIFD.UserComment, metadata.userComment);
  setJpegTag(exif['Exif'], piexif.ExifIFD.LensModel, metadata.lens);
  setJpegByteTag(exif['0th'], piexif.ImageIFD.XPComment, metadata.comment);

  setGps(exif['GPS'], metadata.gpsLatitude, metadata.gpsLongitude);
  setJpegCustomTags(exif['Exif'], metadata.custom);
}

function setJpegTag(group, tagId, value) {
  if (value && String(value).trim()) group[tagId] = String(value).trim();
  else if (group) delete group[tagId];
}

function setJpegByteTag(group, tagId, value) {
  if (!value || !String(value).trim()) {
    delete group[tagId];
    return;
  }
  const text = String(value).trim();
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes.push(code & 255, (code >>> 8) & 255);
  }
  bytes.push(0, 0);
  group[tagId] = bytes;
}

function setJpegCustomTags(exif, custom) {
  if (!custom) return;
  const groups = {
    Keywords: { group: exif, id: 0xa420 },
    Subject: { group: exif, id: 0xa420 },
    'User Comment': { group: exif, id: piexif.ExifIFD.UserComment },
    'GPS Latitude': null,
    'GPS Longitude': null
  };
  for (const name in custom) {
    if (groups[name] && groups[name].group) setJpegTag(groups[name].group, groups[name].id, custom[name]);
  }
}

function setGps(gps, latitude, longitude) {
  if (!gps) gps = {};
  if (latitude) {
    const latitudeValue = parseFloat(String(latitude).replace(',', '.'));
    if (Number.isFinite(latitudeValue)) {
      gps[piexif.GPSIFD.GPSLatitudeRef] = latitudeValue < 0 ? 'S' : 'N';
      gps[piexif.GPSIFD.GPSLatitude] = decimalToDms(Math.abs(latitudeValue));
    }
  } else {
    delete gps[piexif.GPSIFD.GPSLatitudeRef];
    delete gps[piexif.GPSIFD.GPSLatitude];
  }
  if (longitude) {
    const longitudeValue = parseFloat(String(longitude).replace(',', '.'));
    if (Number.isFinite(longitudeValue)) {
      gps[piexif.GPSIFD.GPSLongitudeRef] = longitudeValue < 0 ? 'W' : 'E';
      gps[piexif.GPSIFD.GPSLongitude] = decimalToDms(Math.abs(longitudeValue));
    }
  } else {
    delete gps[piexif.GPSIFD.GPSLongitudeRef];
    delete gps[piexif.GPSIFD.GPSLongitude];
  }
}

function decimalToDms(value) {
  if (!Number.isFinite(value)) return null;
  const degrees = Math.floor(value);
  const minuteFloat = (value - degrees) * 60;
  const minutes = Math.floor(minuteFloat);
  const seconds = (minuteFloat - minutes) * 60;
  return [[degrees, 1], [minutes, 1], [Math.round(seconds * 1000000), 1000000]];
}

function dataUrlToBlob(dataUrl, type) {
  const binary = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: type });
}

async function savePng(file, metadata, removeAll) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const chunks = [bytes.slice(0, 8)];
  let pos = 8;

  while (pos < bytes.length) {
    const length = view.getUint32(pos);
    const name = decoder.decode(bytes.slice(pos + 4, pos + 8));
    const total = 12 + length;
    if (name === 'IEND') {
      if (!removeAll) appendPngMetadata(chunks, metadata, encoder);
      chunks.push(bytes.slice(pos, pos + total));
      break;
    }
    if (name !== 'tEXt' && name !== 'iTXt' && name !== 'zTXt' && name !== 'eXIf') {
      chunks.push(bytes.slice(pos, pos + total));
    }
    pos += total;
  }
  return new Blob(chunks, { type: 'image/png' });
}

function appendPngMetadata(chunks, metadata, encoder) {
  const tags = metadataToTextTags(metadata);
  for (const key in tags) chunks.push(makePngTextChunk(key, tags[key], encoder));
}

// Copies a PNG unchanged except for GPS fields in XMP and its EXIF pointer.
async function clearPngGps(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const chunks = [bytes.slice(0, 8)];
  let pos = 8;

  while (pos + 12 <= bytes.length) {
    const length = view.getUint32(pos);
    const name = decoder.decode(bytes.slice(pos + 4, pos + 8));
    const end = pos + 12 + length;
    if (end > bytes.length) throw new Error('Invalid PNG chunk length.');

    chunks.push(await updatePngGpsChunk(bytes, pos, length, name, decoder, encoder));
    pos = end;
    if (name === 'IEND') break;
  }
  return new Blob(chunks, { type: 'image/png' });
}

async function updatePngGpsChunk(bytes, pos, length, name, decoder, encoder) {
  const original = bytes.slice(pos, pos + 12 + length);
  if (name === 'iTXt') return await clearPngXmpChunk(original, decoder, encoder);
  if (name === 'eXIf') {
    const payload = bytes.slice(pos + 8, pos + 8 + length);
    return makePngChunk('eXIf', stripTiffGpsIfd(payload), encoder);
  }
  return original;
}

async function clearPngXmpChunk(chunk, decoder, encoder) {
  const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  const dataLength = view.getUint32(0);
  const dataStart = 8;
  const dataEnd = dataStart + dataLength;
  const data = chunk.slice(dataStart, dataEnd);
  const keywordEnd = findNullByte(data, 0);
  if (keywordEnd < 0 || keywordEnd + 2 > data.length) return chunk;

  const compressionFlag = data[keywordEnd + 1];
  let textStart = keywordEnd + 3;
  const languageEnd = findNullByte(data, textStart);
  if (languageEnd < 0) return chunk;
  textStart = findNullByte(data, languageEnd + 1) + 1;
  if (textStart <= 0 || textStart > data.length) return chunk;

  let textBytes = data.slice(textStart);
  if (compressionFlag === 1) textBytes = await decompressPngText(textBytes);
  const text = decoder.decode(textBytes);
  const cleanText = stripGpsXmlTags(text);
  if (cleanText === text) return chunk;

  let cleanTextBytes = encoder.encode(cleanText);
  if (compressionFlag === 1) cleanTextBytes = await compressPngText(cleanTextBytes);
  const cleanData = concatenateBytes([data.slice(0, textStart), cleanTextBytes]);
  return makePngChunk('iTXt', cleanData, encoder);
}

function findNullByte(bytes, start) {
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] === 0) return i;
  }
  return -1;
}

function stripGpsXmlTags(xml) {
  let clean = xml.replace(
    /<((?:[A-Za-z_][\w.-]*:)?GPS[A-Za-z0-9_]*)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    ''
  );
  clean = clean.replace(/<(?:[A-Za-z_][\w.-]*:)?GPS[A-Za-z0-9_]*\b[^>]*\/\s*>/gi, '');
  clean = clean.replace(/\s+[A-Za-z_][\w.-]*:GPS[A-Za-z0-9_]*\s*=\s*("[^"]*"|'[^']*')/gi, '');
  return clean;
}

async function decompressPngText(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress compressed PNG text metadata.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function compressPngText(bytes) {
  if (typeof CompressionStream === 'undefined') {
    throw new Error('This browser cannot recompress compressed PNG text metadata.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function concatenateBytes(parts) {
  let totalLength = 0;
  for (let i = 0; i < parts.length; i++) totalLength += parts[i].length;
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (let i = 0; i < parts.length; i++) {
    combined.set(parts[i], offset);
    offset += parts[i].length;
  }
  return combined;
}

function makePngChunk(name, payload, encoder) {
  const chunk = new Uint8Array(12 + payload.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  chunk.set(encoder.encode(name), 4);
  chunk.set(payload, 8);
  view.setUint32(8 + payload.length, crc32(chunk.subarray(4, 8 + payload.length)));
  return chunk;
}

function metadataToTextTags(metadata) {
  const tags = {};
  for (let i = 0; i < pngMetadataFields.length; i++) {
    const field = pngMetadataFields[i][0];
    if (metadata[field]) tags[pngMetadataFields[i][1]] = metadata[field];
  }
  if (metadata.custom) {
    for (const name in metadata.custom) tags[name] = metadata.custom[name];
  }
  return tags;
}

function makePngTextChunk(key, value, encoder) {
  const data = encoder.encode(key + '\0' + value);
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(encoder.encode('tEXt'), 4);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)));
  return chunk;
}

// Removes GPS only while preserving all other WebP chunks and metadata.
async function clearWebpGps(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const chunks = [];
  let pos = 12;

  while (pos + 8 <= bytes.length) {
    const name = decoder.decode(bytes.slice(pos, pos + 4));
    const size = view.getUint32(pos + 4, true);
    const end = pos + 8 + size + (size % 2);
    if (end > bytes.length) throw new Error('Invalid WebP chunk length.');

    chunks.push(updateWebpGpsChunk(bytes, pos, size, name, end, decoder, encoder));
    pos = end;
  }

  return buildWebpBlob(chunks, encoder);
}

function updateWebpGpsChunk(bytes, pos, size, name, end, decoder, encoder) {
  const payload = bytes.slice(pos + 8, pos + 8 + size);
  if (name === 'EXIF') return makeChunk(name, stripTiffGpsIfd(payload), encoder);
  if (name === 'XMP ') return updateWebpXmpChunk(bytes, pos, end, payload, decoder, encoder);
  return bytes.slice(pos, end);
}

function updateWebpXmpChunk(bytes, pos, end, payload, decoder, encoder) {
  const xml = decoder.decode(payload);
  const cleanXml = stripGpsXmlTags(xml);
  if (cleanXml === xml) return bytes.slice(pos, end);
  return makeChunk('XMP ', encoder.encode(cleanXml), encoder);
}

function buildWebpBlob(chunks, encoder) {
  const vp8xIndex = findWebpChunk(chunks, 'VP8X');
  if (vp8xIndex > 0) chunks.unshift(chunks.splice(vp8xIndex, 1)[0]);
  const header = makeRiffHeader(sumChunkLengths(chunks), encoder);
  return new Blob([header, ...chunks], { type: 'image/webp' });
}

function findWebpChunk(chunks, name) {
  const decoder = new TextDecoder();
  for (let i = 0; i < chunks.length; i++) {
    if (decoder.decode(chunks[i].slice(0, 4)) === name) return i;
  }
  return -1;
}

// Hides the TIFF GPS IFD by removing its pointer from the first IFD.
function stripTiffGpsIfd(payload) {
  const info = readTiffIfdInfo(payload);
  for (let i = 0; i < info.entryCount; i++) {
    const entry = info.entriesStart + i * 12;
    if (info.view.getUint16(entry, info.littleEndian) === 0x8825) {
      return removeTiffGpsEntry(payload, info, entry);
    }
  }
  return payload;
}

function readTiffIfdInfo(payload) {
  const tiffStart = hasExifPrefix(payload) ? 6 : 0;
  const tiff = payload.slice(tiffStart);
  if (tiff.length < 8) throw new Error('Invalid EXIF TIFF data.');
  const littleEndian = tiff[0] === 0x49 && tiff[1] === 0x49;
  const bigEndian = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!littleEndian && !bigEndian) throw new Error('Invalid EXIF byte order.');

  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const ifdOffset = view.getUint32(4, littleEndian);
  if (view.getUint16(2, littleEndian) !== 42) throw new Error('Invalid EXIF TIFF header.');
  if (ifdOffset + 2 > tiff.length) throw new Error('Invalid EXIF IFD offset.');
  const entryCount = view.getUint16(ifdOffset, littleEndian);
  const entriesStart = ifdOffset + 2;
  const nextIfdPointer = entriesStart + entryCount * 12;
  if (nextIfdPointer + 4 > tiff.length) throw new Error('Invalid EXIF IFD entries.');
  return { tiffStart, tiff, view, littleEndian, ifdOffset, entryCount, entriesStart, nextIfdPointer };
}

function hasExifPrefix(bytes) {
  return bytes.length >= 6 && bytes[0] === 0x45 && bytes[1] === 0x78 &&
    bytes[2] === 0x69 && bytes[3] === 0x66 && bytes[4] === 0 && bytes[5] === 0;
}

function removeTiffGpsEntry(payload, info, entry) {
  const clean = info.tiff.slice();
  clean.copyWithin(entry, entry + 12, info.nextIfdPointer + 4);
  new DataView(clean.buffer).setUint16(info.ifdOffset, info.entryCount - 1, info.littleEndian);
  if (!info.tiffStart) return clean;
  return concatenateBytes([payload.slice(0, info.tiffStart), clean]);
}

function sumChunkLengths(chunks) {
  let total = 0;
  for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
  return total;
}

function makeRiffHeader(bodyLength, encoder) {
  const header = new Uint8Array(12);
  header.set(encoder.encode('RIFF'), 0);
  new DataView(header.buffer).setUint32(4, 4 + bodyLength, true);
  header.set(encoder.encode('WEBP'), 8);
  return header;
}

async function saveWebp(file, metadata, removeAll) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let chunks = readWebpChunks(bytes, decoder);
  let exifChunk = null;
  if (!removeAll) exifChunk = createWebpExifChunk(metadata, encoder);
  if (exifChunk) chunks.push(exifChunk);
  chunks = updateWebpHeader(chunks, bytes, Boolean(exifChunk), decoder, encoder);
  return buildWebpBlob(chunks, encoder);
}

function readWebpChunks(bytes, decoder) {
  const chunks = [];
  const view = new DataView(bytes.buffer);
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const name = decoder.decode(bytes.slice(pos, pos + 4));
    const size = view.getUint32(pos + 4, true);
    const total = 8 + size + (size % 2);
    if (pos + total > bytes.length) throw new Error('Invalid WebP chunk length.');
    if (name !== 'EXIF' && name !== 'XMP ') chunks.push(bytes.slice(pos, pos + total));
    pos += total;
  }
  return chunks;
}

function updateWebpHeader(chunks, bytes, hasExif, decoder, encoder) {
  const index = chunks.findIndex(chunk => decoder.decode(chunk.slice(0, 4)) === 'VP8X');
  if (index < 0 && !hasExif) return chunks;

  let header;
  if (index >= 0) header = chunks.splice(index, 1)[0];
  else header = makeVp8x(bytes, chunks, encoder);

  header = updateVp8xFlags(header, chunks, hasExif);
  chunks.unshift(header);
  return chunks;
}

function updateVp8xFlags(chunk, chunks, hasExif) {
  const updated = chunk.slice();
  let flags = updated[8] & ~0x38;
  if (hasExif) flags |= 0x08;
  if (hasWebpChunk(chunks, 'ALPH')) flags |= 0x10;
  if (hasWebpChunk(chunks, 'ICCP')) flags |= 0x20;
  updated[8] = flags;
  return updated;
}

function createWebpExifChunk(metadata, encoder) {
  const exif = createWebpExif(metadata);
  const hasMetadata = Object.keys(exif['0th']).length ||
    Object.keys(exif['Exif']).length || Object.keys(exif['GPS']).length;
  if (!hasMetadata) return null;
  const exifBytes = binaryStringToBytes(piexif.dump(exif));
  return makeChunk('EXIF', exifBytes.slice(6), encoder);
}

function hasWebpChunk(chunks, name) {
  for (let i = 0; i < chunks.length; i++) {
    const chunkName = new TextDecoder().decode(chunks[i].slice(0, 4));
    if (chunkName === name) return true;
  }
  return false;
}

function createWebpExif(metadata) {
  const exif = { '0th': {}, 'Exif': {}, 'GPS': {}, 'Interop': {}, '1st': {}, thumbnail: null };
  applyJpegMetadata(exif, metadata);
  return exif;
}

function makeVp8x(bytes, chunks, encoder) {
  const dimensions = readWebpDimensions(bytes);
  const width = dimensions.width;
  const height = dimensions.height;
  if (!width || !height) throw new Error('Could not read WebP image dimensions.');
  const chunk = new Uint8Array(18);
  chunk.set(encoder.encode('VP8X'), 0);
  new DataView(chunk.buffer).setUint32(4, 10, true);
  chunk[8] = 0x08;
  if (hasWebpChunk(chunks, 'ALPH')) chunk[8] |= 0x10;
  if (hasWebpChunk(chunks, 'ICCP')) chunk[8] |= 0x20;
  writeVp8xDimensions(chunk, width, height);
  return chunk;
}

function readWebpDimensions(bytes) {
  let width = 1;
  let height = 1;
  const decoder = new TextDecoder();
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const name = decoder.decode(bytes.slice(pos, pos + 4));
    const size = new DataView(bytes.buffer).getUint32(pos + 4, true);
    if (name === 'VP8 ' && size >= 10) {
      width = (bytes[pos + 14] | (bytes[pos + 15] << 8)) & 0x3fff;
      height = (bytes[pos + 16] | (bytes[pos + 17] << 8)) & 0x3fff;
      break;
    }
    if (name === 'VP8L' && size >= 5) {
      const b1 = bytes[pos + 9];
      const b2 = bytes[pos + 10];
      const b3 = bytes[pos + 11];
      const b4 = bytes[pos + 12];
      width = 1 + ((b2 & 0x3f) << 8 | b1);
      height = 1 + ((b4 & 0x0f) << 10 | b3 << 2 | ((b2 & 0xc0) >> 6));
      break;
    }
    pos += 8 + size + (size % 2);
  }
  return { width, height };
}

function writeVp8xDimensions(chunk, width, height) {
  chunk[12] = (width - 1) & 255;
  chunk[13] = ((width - 1) >>> 8) & 255;
  chunk[14] = ((width - 1) >>> 16) & 255;
  chunk[15] = (height - 1) & 255;
  chunk[16] = ((height - 1) >>> 8) & 255;
  chunk[17] = ((height - 1) >>> 16) & 255;
}

function makeChunk(name, payload, encoder) {
  const chunk = new Uint8Array(8 + payload.length + (payload.length % 2));
  chunk.set(encoder.encode(name), 0);
  new DataView(chunk.buffer).setUint32(4, payload.length, true);
  chunk.set(payload, 8);
  return chunk;
}

function binaryStringToBytes(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return bytes;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
