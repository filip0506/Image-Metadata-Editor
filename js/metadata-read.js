// Metadata groups keep display and text export classifications consistent.
const metadataReadGroups = {
  author: ['Artist', 'Author', 'Creator'],
  title: ['Title'],
  description: ['ImageDescription', 'Description'],
  copyright: ['Copyright', 'Rights'],
  date: ['DateTimeOriginal', 'DateTime', 'CreationTime', 'Creation Time'],
  cameraMake: ['Make'],
  cameraModel: ['Model'],
  software: ['Software'],
  lens: ['Lens', 'LensModel', 'LensModelName'],
  userComment: ['UserComment'],
  comment: ['Comment'],
  keywords: ['Keywords', 'Subject'],
  rights: ['Rights', 'CopyrightNotice', 'License'],
  credit: ['Credit'],
  source: ['Source'],
  gpsLatitude: ['GPSLatitude'],
  gpsLongitude: ['GPSLongitude']
};

const metadataExportGroups = {
  author: ['Artist', 'Author', 'Creator', 'Copyright', 'Rights', 'RightsUsageTerms',
    'CopyrightNotice', 'License', 'Credit', 'Source', 'WebStatement'],
  camera: ['Make', 'Model', 'Camera Make', 'Camera Model', 'Lens', 'LensModel',
    'LensModelName', 'ISO', 'ISOSpeedRatings', 'ExposureTime', 'ExposureProgram',
    'ExposureBiasValue', 'DateTimeOriginal', 'FNumber', 'FocalLength',
    'FocalLengthIn35mmFilm', 'ColorSpace', 'Software', 'Flash', 'WhiteBalance',
    'MeteringMode'],
  file: ['Image Width', 'Image Height', 'ExifImageWidth', 'ExifImageHeight',
    'Bit Depth', 'Color Type', 'ColorSpace', 'FileType', 'Compression'],
  gps: ['GPSLatitude', 'GPSLatitudeRef', 'GPSLongitude', 'GPSLongitudeRef'],
  history: ['History', 'Look']
};

const rawTagParts = [
  'parametric', 'hueadjustment', 'saturationadjustment', 'luminanceadjustment',
  'tonecurve', 'colorgrade', 'pointcolors', 'splittoning', '2012', 'temperature',
  'tint', 'texture', 'clarity', 'dehaze', 'vibrance', 'grain', 'saturation',
  'contrast', 'exposure', 'highlights', 'shadows', 'whites', 'blacks',
  'postcropvignette', 'sharpen', 'noisereduction', 'lensprofile', 'upright',
  'perspective', 'cameraprofile', 'processversion', 'cameracalibration',
  'redeye', 'hassettings', 'alreadyapplied', 'rawfilename', 'makernote',
  'thumbnail'
];

// Reads metadata once and classifies each tag for the editor and export.
async function readImageMetadata(file) {
  const tags = await ExifReader.load(file);
  const result = { fields: readEditableFields(tags), allTags: {}, technicalTags: {}, rawTags: {} };
  for (const key in tags) categorizeReadTag(key, tags[key], result);
  return result;
}

// Places a tag in the right display bucket.
function categorizeReadTag(key, tag, result) {
  let value = tag && tag.description !== undefined ? String(tag.description) : '';
  if (key === 'GPSLatitude' || key === 'GPSLongitude') value = formatGpsTagValue(tag);
  if (isRawTag(key)) result.rawTags[key] = value;
  else if (isTechnicalTag(key, tag)) result.technicalTags[key] = value;
  else result.allTags[key] = value;
}

// Builds editable values using the shared aliases above.
function readEditableFields(tags) {
  const fields = {};
  for (const field in metadataReadGroups) {
    fields[field] = findMetadataValue(tags, metadataReadGroups[field]);
  }
  return fields;
}

// Finds the first available alias in the specified priority order.
function findMetadataValue(tags, aliases) {
  for (let i = 0; i < aliases.length; i++) {
    const tag = findTagByName(tags, aliases[i]);
    if (tag && tag.description !== undefined) return String(tag.description);
  }
  return '';
}

function findTagByName(tags, name) {
  for (const key in tags) {
    if (key.toLowerCase() === name.toLowerCase()) return tags[key];
  }
  return null;
}

// Keeps rational GPS components available for formatted export.
function formatGpsTagValue(tag) {
  if (!tag) return '';
  if (Array.isArray(tag.value) && tag.value.length === 3) {
    return tag.value.map(formatGpsRational).join(' ');
  }
  return tag.description === undefined ? '' : String(tag.description);
}

function formatGpsRational(part) {
  if (Array.isArray(part) && part.length >= 2) return part[0] + '/' + part[1];
  if (part && part.numerator !== undefined) return part.numerator + '/' + part.denominator;
  return String(part);
}

// Detects Adobe development data and binary blocks for the collapsible section.
function isRawTag(key) {
  const name = key.toLowerCase();
  for (let i = 0; i < rawTagParts.length; i++) {
    if (name.indexOf(rawTagParts[i]) !== -1) return true;
  }
  return false;
}

function isTechnicalTag(key, tag) {
  if (metadataExportGroups.file.indexOf(key) !== -1) return true;
  if (/^(MakerNote|Thumbnail)/i.test(key)) return true;
  return tag && tag.description && typeof tag.description === 'object';
}

// Formats metadata into the requested readable report sections.
function exportMetadataText(fileName, dimensions, allTags, technicalTags, rawTags) {
  const tags = combineReadTags(allTags, technicalTags);
  const lines = [];
  addExportSection(lines, 'FILE INFO', buildFileInfo(fileName, dimensions, tags));
  addExportSection(lines, 'AUTHOR & COPYRIGHT', selectExportTags(tags, metadataExportGroups.author));
  addExportSection(lines, 'CAMERA & EXPOSURE', selectExportTags(tags, metadataExportGroups.camera));
  addGpsExportSection(lines, tags);
  addHistoryExportSection(lines, tags);
  addExportSection(lines, 'OTHER TAGS', getOtherExportTags(tags));
  addExportSection(lines, 'RAW / DEVELOPMENT SETTINGS', rawTags);
  return lines.join('\n').trimEnd() + '\n';
}

function combineReadTags(allTags, technicalTags) {
  const tags = {};
  for (const key in allTags) tags[key] = allTags[key];
  for (const key in technicalTags) tags[key] = technicalTags[key];
  return tags;
}

function addExportSection(lines, title, tags) {
  const entries = removeEmptyExportTags(tags);
  if (Object.keys(entries).length === 0) return;
  if (lines.length > 0) lines.push('');
  lines.push('=== ' + title + ' ===');
  appendExportEntries(lines, entries);
}

function buildFileInfo(fileName, dimensions, tags) {
  const result = { 'File Name': fileName };
  if (dimensions.width && dimensions.height) {
    result.Dimensions = dimensions.width + ' x ' + dimensions.height;
  }
  addNamedTags(result, tags, metadataExportGroups.file);
  return result;
}

function addNamedTags(target, source, names) {
  for (const key in source) {
    if (hasName(names, key)) target[key] = source[key];
  }
}

function selectExportTags(tags, names) {
  const selected = {};
  addNamedTags(selected, tags, names);
  return selected;
}

function getOtherExportTags(tags) {
  const excluded = metadataExportGroups.author.concat(metadataExportGroups.camera,
    metadataExportGroups.file, metadataExportGroups.gps, metadataExportGroups.history);
  const other = {};
  for (const key in tags) {
    if (!hasName(excluded, key)) other[key] = tags[key];
  }
  return other;
}

function hasName(names, value) {
  for (let i = 0; i < names.length; i++) {
    if (names[i].toLowerCase() === value.toLowerCase()) return true;
  }
  return false;
}

function removeEmptyExportTags(tags) {
  const result = {};
  for (const key in tags) {
    if (tags[key] !== null && tags[key] !== undefined && String(tags[key]).trim()) {
      result[key] = String(tags[key]).trim();
    }
  }
  return result;
}

function appendExportEntries(lines, tags) {
  const width = getLongestTagName(tags);
  for (const key in tags) appendExportEntry(lines, key, tags[key], width);
}

function getLongestTagName(tags) {
  let width = 0;
  for (const key in tags) width = Math.max(width, key.length);
  return width;
}

function appendExportEntry(lines, key, value, width) {
  const label = key.padEnd(width, ' ');
  if (isHistoryTag(key)) appendHistoryLines(lines, label, value);
  else if (value.indexOf('\n') !== -1) appendMultilineText(lines, label, value);
  else lines.push(label + ': ' + value);
}

function isHistoryTag(key) {
  return key.toLowerCase() === 'history' || key.toLowerCase() === 'look';
}

function appendMultilineText(lines, label, value) {
  const parts = value.split('\n');
  lines.push(label + ': ' + parts[0].trim());
  for (let i = 1; i < parts.length; i++) {
    if (parts[i].trim()) lines.push('  ' + parts[i].trim());
  }
}

function appendHistoryLines(lines, label, value) {
  lines.push(label + ':');
  const items = value.split(';');
  for (let i = 0; i < items.length; i++) {
    if (items[i].trim()) lines.push('  - ' + items[i].trim());
  }
}

function addGpsExportSection(lines, tags) {
  const gps = {};
  const latitude = getGpsExportValue(tags, 'GPSLatitude', 'GPSLatitudeRef');
  const longitude = getGpsExportValue(tags, 'GPSLongitude', 'GPSLongitudeRef');
  if (latitude) gps['GPS Latitude'] = latitude;
  if (longitude) gps['GPS Longitude'] = longitude;
  addExportSection(lines, 'GPS LOCATION', gps);
}

function getGpsExportValue(tags, coordinateName, referenceName) {
  const value = findExportTag(tags, coordinateName);
  if (!value) return '';
  const reference = findExportTag(tags, referenceName);
  const isLatitude = coordinateName === 'GPSLatitude';
  return formatGpsCoordinate(value, reference, isLatitude);
}

function findExportTag(tags, name) {
  for (const key in tags) {
    if (key.toLowerCase() === name.toLowerCase()) return String(tags[key]);
  }
  return '';
}

function formatGpsCoordinate(value, reference, isLatitude) {
  const decimal = parseGpsDecimal(value);
  if (!Number.isFinite(decimal)) return value;
  const direction = getGpsDirection(decimal, reference, isLatitude);
  const absolute = Math.abs(decimal);
  const degrees = Math.floor(absolute);
  const minuteValue = (absolute - degrees) * 60;
  const minutes = Math.floor(minuteValue);
  const seconds = ((minuteValue - minutes) * 60).toFixed(2);
  return degrees + '° ' + minutes + "' " + seconds + '" ' + direction +
    ' (' + decimal.toFixed(6) + ')';
}

function getGpsDirection(decimal, reference, isLatitude) {
  if (reference) return reference.toUpperCase();
  if (isLatitude) return decimal < 0 ? 'S' : 'N';
  return decimal < 0 ? 'W' : 'E';
}

function parseGpsDecimal(value) {
  const text = String(value).trim();
  if (text.indexOf('°') !== -1) return parseDegreeText(text);
  if (text.indexOf('/') === -1) return parseFloat(text.replace(',', '.'));
  return parseRationalDms(text);
}

function parseDegreeText(text) {
  const parts = text.split('°');
  const minutesParts = (parts[1] || '').split("'");
  const degrees = parseFloat(parts[0]);
  const minutes = parseFloat(minutesParts[0]);
  const seconds = parseFloat((minutesParts[1] || '').replace('"', ''));
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) return NaN;
  return degrees + minutes / 60 + seconds / 3600;
}

function parseRationalDms(text) {
  const parts = text.split(' ');
  if (parts.length < 3) return NaN;
  const degrees = parseGpsRational(parts[0]);
  const minutes = parseGpsRational(parts[1]);
  const seconds = parseGpsRational(parts[2]);
  if (!Number.isFinite(degrees) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) return NaN;
  return degrees + minutes / 60 + seconds / 3600;
}

function parseGpsRational(text) {
  const parts = text.split('/');
  if (parts.length !== 2) return parseFloat(text);
  const numerator = parseFloat(parts[0]);
  const denominator = parseFloat(parts[1]);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return NaN;
  return numerator / denominator;
}

function addHistoryExportSection(lines, tags) {
  addExportSection(lines, 'EDIT HISTORY', selectExportTags(tags, metadataExportGroups.history));
}
