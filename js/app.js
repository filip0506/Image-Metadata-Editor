const fileInput = document.getElementById('fileInput');
const uploadArea = document.getElementById('uploadArea');
const fileNameText = document.getElementById('fileNameText');
const editorBox = document.getElementById('editorBox');
const imagePreview = document.getElementById('imagePreview');
const editableFields = document.getElementById('editableFields');
const customFields = document.getElementById('customFields');
const metadataDisplay = document.getElementById('metadataDisplay');
const technicalDisplay = document.getElementById('technicalDisplay');
const rawSettingsDisplay = document.getElementById('rawSettingsDisplay');
const rawSettingsBox = document.getElementById('rawSettingsBox');
const customTagName = document.getElementById('customTagName');
const customTagValue = document.getElementById('customTagValue');
const statusMessage = document.getElementById('statusMessage');

let selectedFile = null;
let currentTags = {};
let currentTechnicalTags = {};
let currentRawTags = {};
let previewDimensions = { width: 0, height: 0 };
let customValues = {};
let statusTimer = null;

const fieldDefinitions = [
  { key: 'author', label: 'Author / Artist', type: 'text', placeholder: 'Jane Doe' },
  { key: 'title', label: 'Title', type: 'text', placeholder: 'Image title' },
  { key: 'description', label: 'Description', type: 'textarea', placeholder: 'Photo description' },
  { key: 'copyright', label: 'Copyright', type: 'text', placeholder: '© 2026 Jane Doe' },
  { key: 'date', label: 'Date Taken (YYYY:MM:DD HH:MM:SS)', type: 'date', placeholder: '2026:11:22 15:30:00' },
  { key: 'cameraMake', label: 'Camera Make', type: 'text', placeholder: 'Camera manufacturer' },
  { key: 'cameraModel', label: 'Camera Model', type: 'text', placeholder: 'Camera model' },
  { key: 'software', label: 'Software', type: 'text', placeholder: 'Editing software' },
  { key: 'lens', label: 'Lens', type: 'text', placeholder: 'Lens model' },
  { key: 'userComment', label: 'User Comment', type: 'text', placeholder: 'Comment' },
  { key: 'comment', label: 'Comment', type: 'textarea', placeholder: 'Comment', optional: true },
  { key: 'keywords', label: 'Keywords', type: 'text', placeholder: 'nature, travel' },
  { key: 'rights', label: 'Rights / License', type: 'text', placeholder: 'Usage rights' },
  { key: 'credit', label: 'Credit', type: 'text', placeholder: 'Photographer credit' },
  { key: 'source', label: 'Source', type: 'text', placeholder: 'Source organization' },
  { key: 'gpsLatitude', label: 'GPS Latitude', type: 'text', placeholder: '51.5074' },
  { key: 'gpsLongitude', label: 'GPS Longitude', type: 'text', placeholder: '-0.1278' }
];

initTheme();
createEditableFields();

fileInput.addEventListener('change', function (event) {
  const file = event.target.files.item(0);
  if (file) loadFile(file);
});

uploadArea.addEventListener('dragover', function (event) {
  event.preventDefault();
  uploadArea.classList.add('drag-over');
});
uploadArea.addEventListener('dragleave', function () {
  uploadArea.classList.remove('drag-over');
});
uploadArea.addEventListener('drop', function (event) {
  event.preventDefault();
  uploadArea.classList.remove('drag-over');
  const file = event.dataTransfer.files.item(0);
  if (file) loadFile(file);
});

document.getElementById('saveButton').addEventListener('click', onSaveClicked);
document.getElementById('clearButton').addEventListener('click', onClearClicked);
document.getElementById('gpsClearButton').addEventListener('click', onClearGpsClicked);
document.getElementById('exportButton').addEventListener('click', onExportClicked);
document.getElementById('addCustomButton').addEventListener('click', addCustomTag);
document.getElementById('themeButton').addEventListener('click', toggleTheme);

function createEditableFields() {
  editableFields.textContent = '';
  for (const definition of fieldDefinitions) {
    const label = document.createElement('label');
    label.className = 'form-group';
    label.id = 'fieldGroup_' + definition.key;
    if (definition.optional) label.hidden = true;

    const text = document.createElement('span');
    text.textContent = definition.label;
    label.appendChild(text);

    if (definition.type === 'date') {
      const row = document.createElement('div');
      row.className = 'date-row';
      const input = document.createElement('input');
      input.id = 'field_' + definition.key;
      input.type = 'text';
      input.placeholder = definition.placeholder;
      const nowButton = document.createElement('button');
      nowButton.type = 'button';
      nowButton.className = 'btn-secondary';
      nowButton.textContent = 'Set to Now';
      nowButton.addEventListener('click', function () {
        input.value = formatNow();
      });
      row.appendChild(input);
      row.appendChild(nowButton);
      label.appendChild(row);
    } else if (definition.type === 'textarea') {
      const input = document.createElement('textarea');
      input.id = 'field_' + definition.key;
      input.placeholder = definition.placeholder;
      input.rows = 2;
      input.addEventListener('input', resizeTextareas);
      label.appendChild(input);
    } else {
      const input = document.createElement('input');
      input.id = 'field_' + definition.key;
      input.type = 'text';
      input.placeholder = definition.placeholder;
      label.appendChild(input);
    }
    editableFields.appendChild(label);
  }
}

function formatNow() {
  const now = new Date();
  const pad = function (number) { return String(number).padStart(2, '0'); };
  return now.getFullYear() + ':' + pad(now.getMonth() + 1) + ':' + pad(now.getDate()) +
    ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
}

async function loadFile(file) {
  if (!isSupportedFile(file)) {
    showStatus('Please choose a JPG, PNG, or WebP image.');
    return;
  }

  selectedFile = file;
  customValues = {};
  customFields.textContent = '';
  fileNameText.textContent = file.name;
  if (imagePreview.src && imagePreview.src.startsWith('blob:')) URL.revokeObjectURL(imagePreview.src);
  imagePreview.src = URL.createObjectURL(file);
  editorBox.classList.remove('hidden');

  await new Promise(function (resolve) {
    if (imagePreview.complete) resolve();
    else imagePreview.onload = resolve;
  });
  previewDimensions.width = imagePreview.naturalWidth;
  previewDimensions.height = imagePreview.naturalHeight;

  try {
    const result = await readImageMetadata(file);
    currentTags = result.allTags;
    currentTechnicalTags = result.technicalTags;
    currentRawTags = result.rawTags;
    for (const definition of fieldDefinitions) {
      document.getElementById('field_' + definition.key).value = result.fields[definition.key] || '';
      if (definition.optional) {
        document.getElementById('fieldGroup_' + definition.key).hidden =
          !hasTag(result.allTags, definition.key);
      }
    }
    resizeTextareas();
    metadataDisplay.textContent = Object.keys(result.allTags).length
      ? formatTagList(result.allTags)
      : 'No metadata found in this image.';
    technicalDisplay.textContent = Object.keys(result.technicalTags).length
      ? formatTagList(result.technicalTags)
      : 'No technical tags found.';
    rawSettingsDisplay.textContent = Object.keys(result.rawTags).length
      ? formatTagList(result.rawTags)
      : 'No raw or development settings found.';
    rawSettingsBox.hidden = Object.keys(result.rawTags).length === 0;
  } catch (error) {
    currentTags = {};
    currentTechnicalTags = {};
    currentRawTags = {};
    metadataDisplay.textContent = 'Could not read metadata: ' + error.message;
  }
}

function resizeTextareas() {
  const maxHeight = 180;
  const textareas = editableFields.querySelectorAll('textarea');
  for (let i = 0; i < textareas.length; i++) {
    const field = textareas[i];
    field.style.height = 'auto';
    const nextHeight = Math.min(field.scrollHeight, maxHeight);
    field.style.height = nextHeight + 'px';
    field.style.overflowY = field.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }
}

function hasTag(tags, tagName) {
  for (const key in tags) {
    if (key.toLowerCase() === tagName.toLowerCase()) return true;
  }
  return false;
}

function isSupportedFile(file) {
  return file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.(jpe?g|png|webp)$/i.test(file.name);
}

function formatTagList(tags) {
  return Object.keys(tags).map(function (key) {
    return key + ': ' + (tags[key] === '' ? '(empty)' : tags[key]);
  }).join('\n');
}

function addCustomTag() {
  const name = customTagName.value.trim();
  const value = customTagValue.value.trim();
  if (!name) {
    showStatus('Enter a custom tag name.');
    return;
  }
  customValues[name] = value;
  renderCustomField(name, value);
  customTagName.value = '';
  customTagValue.value = '';
}

function renderCustomField(name, value) {
  let existing = document.getElementById('custom_' + safeId(name));
  if (!existing) {
    existing = document.createElement('label');
    existing.className = 'form-group custom-field';
    existing.id = 'custom_' + safeId(name);
    const span = document.createElement('span');
    span.textContent = name;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.addEventListener('input', function () {
      customValues[name] = input.value;
    });
    existing.appendChild(span);
    existing.appendChild(input);
    customFields.appendChild(existing);
  } else {
    existing.querySelector('input').value = value;
  }
}

function safeId(text) {
  return text.replace(/[^a-z0-9]/gi, '_');
}

function collectMetadata() {
  const metadata = { custom: customValues };
  for (const definition of fieldDefinitions) {
    const input = document.getElementById('field_' + definition.key);
    metadata[definition.key] = input.value.trim();
  }
  return metadata;
}

async function onSaveClicked() {
  if (!selectedFile) return;
  try {
    const blob = await writeImageMetadata(selectedFile, collectMetadata(), false, false);
    downloadFile(blob, 'edited_' + selectedFile.name);
    showStatus('Saved as edited_' + selectedFile.name);
  } catch (error) {
    showStatus('Could not save image: ' + error.message);
  }
}

async function onClearClicked() {
  if (!selectedFile) return;
  try {
    const blob = await writeImageMetadata(selectedFile, {}, true, false);
    downloadFile(blob, 'clean_' + selectedFile.name);
    showStatus('Metadata removed and downloaded as clean_' + selectedFile.name);
  } catch (error) {
    showStatus('Could not strip metadata: ' + error.message);
  }
}

async function onClearGpsClicked() {
  if (!selectedFile) return;
  try {
    const metadata = collectMetadata();
    metadata.gpsLatitude = '';
    metadata.gpsLongitude = '';
    const blob = await writeImageMetadata(selectedFile, metadata, false, true);
    downloadFile(blob, 'edited_' + selectedFile.name);
    showStatus('GPS metadata cleared and file downloaded.');
  } catch (error) {
    showStatus('Could not clear GPS metadata: ' + error.message);
  }
}

function onExportClicked() {
  if (!selectedFile) return;
  const text = exportMetadataText(
    selectedFile.name,
    previewDimensions,
    currentTags,
    currentTechnicalTags,
    currentRawTags
  );
  downloadFile(new Blob([text], { type: 'text/plain;charset=utf-8' }), selectedFile.name + '_metadata.txt');
  showStatus('Metadata report exported.');
}

function downloadFile(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

function showStatus(message) {
  statusMessage.textContent = message;
  statusMessage.classList.add('visible');
  clearTimeout(statusTimer);
  statusTimer = setTimeout(function () { statusMessage.classList.remove('visible'); }, 3500);
}

function initTheme() {
  let theme = null;
  try { theme = localStorage.getItem('imageMetadataTheme'); } catch (error) {}
  if (!theme) theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  applyTheme(theme);
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem('imageMetadataTheme', next); } catch (error) {}
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.getElementById('themeButton').textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
}
