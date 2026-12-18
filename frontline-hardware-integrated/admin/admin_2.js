/* ============================================================
   BACKEND CONFIG
   ============================================================ */
let SUPABASE_URL = 'https://bgnykjzxnknyvefytnjj.supabase.co'.trim();
let SUPABASE_ANON_KEY = 'sb_publishable_VSzgwX0q4NsjFezuua_dCQ_Br1bE9EE'.trim();
let BACKEND_CONFIGURED = false;
let STOREFRONT_ASSET_PREFIX = '../index_24/';

let supabaseClient = null;
let SUPABASE_LOAD_ERROR = null;
let allProducts = [];
let homepageDealProducts = {
  dealsUnder100: [],
  deals101500: [],
  deals5011000: [],
  hotPicks: []
};
let allLeads = [];
let allOffers = [];
let editingPhotoFile = null;
let editingOfferPhotoFile = null;
let adBannerFile = null;
let adBannerMediaUrl = '';
let adBannerMediaType = '';
let adBannerPreviewObjectUrl = '';
let currentSession = null;
let currentUserRole = '';
let authSubscription = null;

window.addEventListener('error', (event)=>{
  console.error('Unhandled script error:', event.error || event.message);
  if(document.getElementById('toastWrap')){
    showToast('err', 'A page error occurred. Please refresh.');
  }
});

window.addEventListener('unhandledrejection', (event)=>{
  console.error('Unhandled async error:', event.reason);
  if(document.getElementById('toastWrap')){
    showToast('err', 'A background request failed. Please retry.');
  }
});

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000){
  const controller = new AbortController();
  const timeout = setTimeout(()=> controller.abort(), timeoutMs);
  try{
    return await fetch(url, { ...options, signal: controller.signal });
  }finally{
    clearTimeout(timeout);
  }
}

const state = {
  products:{ page:1, pageSize:8, search:'', availability:'', sort:'created_desc', colSort:{col:'',dir:1} },
  offers:{ page:1, pageSize:8, search:'', active:'', sort:'sort_asc' },
  leads:{ page:1, pageSize:8, search:'', source:'', sort:'date_desc' }
};
const IMAGE_UPLOAD_QUALITY_KEY = 'frontlineImageUploadQuality';
const IMAGE_FALLBACK_DATA_URL = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2264%22 height=%2264%22 viewBox=%220 0 64 64%22%3E%3Crect width=%2264%22 height=%2264%22 fill=%22%23eee%22/%3E%3C/svg%3E';
let heicConverterPromise = null;
const HOMEPAGE_DEAL_SECTIONS = [
  { key:'dealsUnder100', pickerId:'homepageDealProductsUnder100', title:'The KES 99 Bob Zone' },
  { key:'deals101500', pickerId:'homepageDealProducts101500', title:'Big Value Under KES 500' },
  { key:'deals5011000', pickerId:'homepageDealProducts5011000', title:'Your First Workshop' }
];
const HOT_PICKS_SECTION = { key:'hotPicks', pickerId:'homepageDealProductsHotPicks', title:'Hardware Hot Picks' };
const ALL_HOME_PAGE_DEAL_SECTIONS = [...HOMEPAGE_DEAL_SECTIONS, HOT_PICKS_SECTION];

async function convertHeicToJpeg(file, quality){
  heicConverterPromise ||= import('https://cdn.jsdelivr.net/npm/@keeratita/heic-converter@0.4.1/dist/index.mjs');
  const { convertHeic } = await heicConverterPromise;
  return convertHeic(file, { to:'jpeg', quality });
}

function getImageUploadQuality(){
  try{
    const savedQuality = Number(localStorage.getItem(IMAGE_UPLOAD_QUALITY_KEY));
    if(Number.isFinite(savedQuality) && savedQuality >= 40 && savedQuality <= 100){
      return savedQuality / 100;
    }
  }catch(_err){}
  return 0.82;
}

function initImageUploadQualityControl(){
  const slider = document.getElementById('imageUploadQuality');
  const output = document.getElementById('imageUploadQualityValue');
  if(!slider || !output) return;

  slider.value = String(Math.round(getImageUploadQuality() * 100));
  const updateQuality = ()=>{
    const percentage = Number(slider.value);
    output.value = `${percentage}%`;
    output.textContent = `${percentage}%`;
    try{
      localStorage.setItem(IMAGE_UPLOAD_QUALITY_KEY, String(percentage));
    }catch(_err){}
  };
  slider.addEventListener('input', updateQuality);
  updateQuality();
}

function recomputeBackendConfigured(){
  const isSupabaseUrlValid = /^https:\/\/bgnykjzxnknyvefytnjj\.supabase\.co$/i.test(SUPABASE_URL);
  const isSupabaseKeyValid =
    !!SUPABASE_ANON_KEY &&
    !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY') &&
    !/service_role|secret|password/i.test(SUPABASE_ANON_KEY) &&
    (SUPABASE_ANON_KEY.startsWith('sb_publishable_') || SUPABASE_ANON_KEY.startsWith('eyJ'));
  BACKEND_CONFIGURED = isSupabaseUrlValid && isSupabaseKeyValid;
}

function initSupabaseClient(){
  recomputeBackendConfigured();
  supabaseClient = null;
  SUPABASE_LOAD_ERROR = null;
  if(!BACKEND_CONFIGURED) return;
  try{
    if(!window.supabase) throw new Error('Supabase library did not load. Check connection and reload.');
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }catch(err){
    SUPABASE_LOAD_ERROR = err.message;
  }
}

async function loadRuntimeConfig(){
  try{
    const res = await fetchWithTimeout('admin-config.json', { cache:'no-store' }, 8000);
    if(!res.ok) return;
    const cfg = await res.json();
    const configuredUrl = cfg?.supabase?.url ? String(cfg.supabase.url).trim() : SUPABASE_URL;
    const configuredKey = cfg?.supabase?.anonKey ? String(cfg.supabase.anonKey).trim() : SUPABASE_ANON_KEY;
    if(/^https:\/\/bgnykjzxnknyvefytnjj\.supabase\.co$/i.test(configuredUrl) &&
       !/service_role|secret|password/i.test(configuredKey) &&
       (configuredKey.startsWith('sb_publishable_') || configuredKey.startsWith('eyJ'))){
      SUPABASE_URL = configuredUrl;
      SUPABASE_ANON_KEY = configuredKey;
      if(['../', '../index_24/'].includes(cfg?.storefrontAssetPrefix)){
        STOREFRONT_ASSET_PREFIX = cfg.storefrontAssetPrefix;
      }
    }else{
      console.warn('Rejected invalid Supabase runtime configuration.');
    }
  }catch(err){
    console.warn('Could not load admin runtime config, using JS defaults:', err);
  }
}

/* ---------- helpers ---------- */
function showToast(type, text){
  const wrap = document.getElementById('toastWrap');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  wrap.appendChild(el);
  setTimeout(()=> el.remove(), 2800);
}

function setMessage(id, type, text){
  const msg = document.getElementById(id);
  msg.className = `msg show ${type}`;
  msg.textContent = text;
}

function normalizeImageDecodeMessage(raw){
  const message = String(raw || '').trim();
  if(!message) return 'This image could not be decoded. Please try another file.';
  if(/source image could not be decoded|could not be decoded|image.*decode|decode.*image/i.test(message)){
    return 'This image could not be decoded. Please try another file or re-save it as a JPG, PNG, or WebP.';
  }
  return message;
}

function clearMessage(id){
  const msg = document.getElementById(id);
  msg.className = 'msg';
  msg.textContent = '';
}

function bindSectionToggle(buttonId){
  const button = document.getElementById(buttonId);
  const head = button?.closest('.section-settings-head');
  if(!button || !head) return;

  button.addEventListener('click', ()=>{
    const collapsed = head.classList.toggle('collapsed');
    button.setAttribute('aria-expanded', String(!collapsed));
  });
}

bindSectionToggle('sectionToggle');
bindSectionToggle('popularCategoriesToggle');

const DEFAULT_SITE_SETTINGS = {
  eyebrow: 'Top Products',
  title: 'Favourite-selling Products',
  description: 'Hand-picked items that sell fast at the counter — good margins, reliable stock and easy to explain to customers. Tap any item to view details or message us on WhatsApp for bulk pricing.',
  popularCategories: {
    eyebrow: 'Popular Categories',
    title: 'Shop by Hardware Need',
    cards: [
      { title: 'Power Tools Nairobi', text: 'Drills, impact tools, grinders, and cordless power solutions for homes and contractors.', link: 'power-tools.html', image: 'products/Seweco-Paints-Wood-Finishes-NC-Sanding-Sealer-4.4-Liters_213x234.avif' },
      { title: 'Door Locks & Security', text: 'Quality door locks, lever sets, and security hardware for homes, offices, and rentals.', link: 'door-locks-security.html', image: 'products/Union-Assa-Abloy-Lever-Lockset-Door-Locks_213x234.avif' },
      { title: 'Building Materials Nairobi', text: 'Adhesives, finishes, and site essentials for renovation, construction, and finishing work.', link: 'building-materials.html', image: 'products/Conta-Contact-Adhesive-1000ml_213x234.avif' },
      { title: 'Paints & Finishes', text: 'Interior and exterior paints, sealers, thinners, and wood finishes for clean results.', link: 'paints-and-finishes.html', image: 'products/Seweco-Paints-Super-Standard-Thinner-5-Liters_213x234.avif' },
      { title: 'Safety Gear Nairobi', text: 'Work gloves, protective gear, and essential safety items for daily site productivity.', link: 'safety-gear.html', image: 'products/Union-Mortice-Lockset-Door-Lock_213x234.avif' }
    ]
  }
};

function applySiteSettings(settings = DEFAULT_SITE_SETTINGS){
  document.getElementById('sectionEyebrow').value = settings.eyebrow || DEFAULT_SITE_SETTINGS.eyebrow;
  document.getElementById('sectionTitle').value = settings.title || DEFAULT_SITE_SETTINGS.title;
  document.getElementById('sectionDescription').value = settings.description || DEFAULT_SITE_SETTINGS.description;

  const hotPicks = settings.hotPicks || {};
  document.getElementById('hotPicksWord').value = String(hotPicks.word || 'HARDWARE').trim() || 'HARDWARE';

  const popular = settings.popularCategories || DEFAULT_SITE_SETTINGS.popularCategories;
  document.getElementById('popularCategoriesEyebrow').value = popular.eyebrow || DEFAULT_SITE_SETTINGS.popularCategories.eyebrow;
  document.getElementById('popularCategoriesTitle').value = popular.title || DEFAULT_SITE_SETTINGS.popularCategories.title;

  const advertisement = settings.advertisement || {};
  document.getElementById('adBannerTitle').value = advertisement.title || '';
  document.getElementById('adBannerText').value = advertisement.text || '';
  document.getElementById('adBannerLink').value = advertisement.link || '';
  document.getElementById('adBannerEnabled').checked = advertisement.enabled === true;
  adBannerMediaUrl = advertisement.mediaUrl || '';
  adBannerMediaType = advertisement.mediaType || '';
  renderAdminAdBannerPreview(adBannerMediaUrl, adBannerMediaType);

  const howToVideos = settings.howToVideos || {};
  document.getElementById('howToVideosEyebrow').value = howToVideos.eyebrow || 'Learn with Frontline';
  document.getElementById('howToVideosTitle').value = howToVideos.title || 'How-To Videos';
  document.getElementById('howToVideosEnabled').checked = howToVideos.enabled !== false;
  renderHowToVideoEditor(Array.isArray(howToVideos.videos) ? howToVideos.videos : []);

  const fridayFest = settings.fridayFest || {};
  const fridayFestEyebrow = String(fridayFest.eyebrow || '').trim();
  const fridayFestTitle = String(fridayFest.title || '').trim();
  document.getElementById('fridayFestEyebrow').value = !fridayFestEyebrow || fridayFestEyebrow === 'FRONTLINE FRIDAY FEST' ? 'MEGA DEALS' : fridayFestEyebrow;
  document.getElementById('fridayFestTitle').value = !fridayFestTitle || fridayFestTitle === 'FRONTLINE FRIDAY FEST' ? 'FRONTLINE MEGA BUNDLES' : fridayFestTitle;
  document.getElementById('fridayFestConfettiEnabled').checked = fridayFest.confettiEnabled !== false;

  const cards = Array.isArray(popular.cards) && popular.cards.length ? popular.cards : DEFAULT_SITE_SETTINGS.popularCategories.cards;
  for (let i = 0; i < 5; i++) {
    const card = cards[i] || {};
    document.getElementById(`popularCategory${i + 1}Title`).value = card.title || '';
    document.getElementById(`popularCategory${i + 1}Text`).value = card.text || '';
    document.getElementById(`popularCategory${i + 1}Link`).value = card.link || '';
    const imageInput = document.getElementById(`popularCategory${i + 1}Image`);
    const preview = document.getElementById(`popularCategory${i + 1}Preview`);
    imageInput.value = card.image || '';
    if (preview) {
      const imgUrl = safeImageUrl(card.image || '');
      preview.innerHTML = imgUrl ? `<img src="${escapeAttr(imgUrl)}" alt="preview">` : '<i class="fa-solid fa-image"></i>';
    }
  }
}

function renderAdminAdBannerPreview(mediaUrl, mediaType, localFile = null){
  const preview = document.getElementById('adBannerPreview');
  if(!preview) return;
  if(adBannerPreviewObjectUrl){
    URL.revokeObjectURL(adBannerPreviewObjectUrl);
    adBannerPreviewObjectUrl = '';
  }
  preview.replaceChildren();
  if(!mediaUrl && !localFile){
    const icon = document.createElement('i');
    icon.className = 'fa-solid fa-photo-film';
    const label = document.createElement('span');
    label.textContent = 'No media selected';
    preview.append(icon, label);
    return;
  }

  const source = localFile ? (adBannerPreviewObjectUrl = URL.createObjectURL(localFile)) : mediaUrl;
  if(mediaType === 'video'){
    const video = document.createElement('video');
    video.controls = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = source;
    preview.append(video);
  }else{
    const image = document.createElement('img');
    image.src = source;
    image.alt = 'Advertisement preview';
    preview.append(image);
  }
}

function detectVideoContentType(file){
  const type = String(file?.type || '').toLowerCase();
  const extension = String(file?.name || '').toLowerCase().split('.').pop();
  if(type === 'video/mp4' || extension === 'mp4') return 'video/mp4';
  if(type === 'video/webm' || extension === 'webm') return 'video/webm';
  if(type === 'video/quicktime' || extension === 'mov') return 'video/quicktime';
  return '';
}

async function uploadVideoToStorage(file, contentType, folder){
  const extensions = { 'video/mp4':'mp4', 'video/webm':'webm', 'video/quicktime':'mov' };
  const extension = extensions[contentType];
  if(!extension) throw new Error('Choose an MP4, WebM, or MOV video.');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${extension}`;
  const uploadErrors = [];
  for(const bucketName of ['offer-photos', 'offers', 'product-photos', 'product-photo']){
    const { error } = await supabaseClient.storage.from(bucketName).upload(path, file, {
      cacheControl:'3600', contentType, upsert:false
    });
    if(error){
      uploadErrors.push(`${bucketName}: ${error.message || 'Upload failed.'}`);
      continue;
    }
    const { data } = supabaseClient.storage.from(bucketName).getPublicUrl(path);
    if(data?.publicUrl) return data.publicUrl;
    throw new Error('Video uploaded, but no public URL was returned.');
  }
  throw new Error(`Video upload failed (${uploadErrors.join(' | ')}). Check the media bucket configuration and Storage upload policies.`);
}

document.getElementById('adBannerMedia')?.addEventListener('change', async (event)=>{
  const file = event.target.files?.[0];
  if(!file) return;
  const videoType = detectVideoContentType(file);
  if(videoType && file.size > 50 * 1024 * 1024){
    event.target.value = '';
    showToast('err', 'Videos must be 50 MB or smaller.');
    return;
  }
  try{
    if(videoType){
      adBannerFile = file;
      adBannerMediaType = 'video';
    }else{
      adBannerFile = await prepareImage(file);
      adBannerMediaType = 'image';
    }
    renderAdminAdBannerPreview('', adBannerMediaType, adBannerFile);
    setMessage('adBannerMsg', 'ok', 'Media ready. Save the banner to publish it.');
  }catch(error){
    adBannerFile = null;
    event.target.value = '';
    renderAdminAdBannerPreview(adBannerMediaUrl, adBannerMediaType);
    setMessage('adBannerMsg', 'err', error.message || 'Could not prepare this media.');
  }
});

function renderHowToVideoEditor(videos = []){
  const editor = document.getElementById('howToVideoEditor');
  if(!editor) return;
  editor.replaceChildren();
  const items = Array.isArray(videos) && videos.length ? videos : [{}];
  items.slice(0, 6).forEach((video, index)=> addHowToVideoEditorRow(video, index + 1));
}

function normalizeHowToVideoUrl(value){
  let raw = String(value || '').trim();
  if(!raw) return '';
  if(!/^https?:\/\//i.test(raw) && /^(?:www\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com)(?:\/|$)/i.test(raw)){
    raw = `https://${raw}`;
  }
  try{
    const url = new URL(raw);
    if(url.protocol !== 'https:' || url.username || url.password) return '';
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    if(['youtube.com', 'youtube-nocookie.com', 'm.youtube.com', 'music.youtube.com'].includes(host) || host === 'youtu.be'){
      const parts = url.pathname.split('/').filter(Boolean);
      const id = host === 'youtu.be'
        ? parts[0]
        : url.searchParams.get('v') || (['embed', 'shorts', 'live'].includes(parts[0]) ? parts[1] : '');
      return id ? url.href : '';
    }
    if(host === 'vimeo.com' || host === 'player.vimeo.com'){
      return url.pathname.split('/').some(part => /^\d+$/.test(part)) ? url.href : '';
    }
    return /\.(mp4|webm)$/i.test(url.pathname) ? url.href : '';
  }catch(_err){
    return '';
  }
}

function addHowToVideoEditorRow(video = {}, index = null){
  const editor = document.getElementById('howToVideoEditor');
  if(!editor) return;
  if(editor.children.length >= 6){
    showToast('err', 'You can add up to 6 How-To videos.');
    return;
  }

  const row = document.createElement('div');
  row.className = 'how-to-video-row';

  const titleField = document.createElement('div');
  titleField.className = 'field';
  const titleLabel = document.createElement('label');
  titleLabel.textContent = 'Video title';
  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'how-to-video-title';
  titleInput.maxLength = 120;
  titleInput.placeholder = 'e.g. How to choose a drill';
  titleInput.value = video.title || '';
  titleField.append(titleLabel, titleInput);

  const urlField = document.createElement('div');
  urlField.className = 'field';
  const urlLabel = document.createElement('label');
  urlLabel.textContent = 'Video URL';
  const urlInput = document.createElement('input');
  urlInput.type = 'url';
  urlInput.className = 'how-to-video-url';
  urlInput.placeholder = 'YouTube, Vimeo, or direct MP4/WebM URL';
  urlInput.value = video.url || '';
  urlField.append(urlLabel, urlInput);

  const uploadField = document.createElement('div');
  uploadField.className = 'field how-to-video-upload-field';
  const uploadLabel = document.createElement('label');
  uploadLabel.textContent = 'Or upload MP4/WebM (max 50 MB)';
  const uploadInput = document.createElement('input');
  uploadInput.type = 'file';
  uploadInput.accept = 'video/mp4,video/webm,.mp4,.webm';
  uploadInput.className = 'how-to-video-file';
  const uploadStatus = document.createElement('small');
  uploadStatus.className = 'how-to-video-upload-status';
  uploadStatus.setAttribute('role', 'status');
  const preview = document.createElement('video');
  preview.className = 'how-to-video-upload-preview';
  preview.controls = true;
  preview.playsInline = true;
  preview.preload = 'metadata';
  preview.hidden = true;
  let previewObjectUrl = '';
  uploadInput.addEventListener('change', async ()=>{
    const file = uploadInput.files?.[0];
    if(!file) return;
    const contentType = detectVideoContentType(file);
    if(!['video/mp4', 'video/webm'].includes(contentType)){
      uploadStatus.className = 'how-to-video-upload-status error';
      uploadStatus.textContent = 'Choose an MP4 or WebM video file.';
      uploadInput.value = '';
      return;
    }
    if(file.size > 50 * 1024 * 1024){
      uploadStatus.className = 'how-to-video-upload-status error';
      uploadStatus.textContent = 'Videos must be 50 MB or smaller.';
      uploadInput.value = '';
      return;
    }
    if(!supabaseClient || !BACKEND_CONFIGURED || !isAllowed('edit_product')){
      uploadStatus.className = 'how-to-video-upload-status error';
      uploadStatus.textContent = 'Sign in with a staff account that can edit website sections before uploading.';
      uploadInput.value = '';
      return;
    }

    if(previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = URL.createObjectURL(file);
    preview.src = previewObjectUrl;
    preview.hidden = false;
    row.dataset.uploading = 'true';
    uploadInput.disabled = true;
    uploadStatus.className = 'how-to-video-upload-status';
    uploadStatus.textContent = 'Uploading video...';
    try{
      const publicUrl = await uploadVideoToStorage(file, contentType, 'how-to-videos');
      urlInput.value = publicUrl;
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = '';
      preview.src = publicUrl;
      uploadStatus.className = 'how-to-video-upload-status success';
      uploadStatus.textContent = 'Upload complete. Save How-To Videos to publish it.';
    }catch(error){
      uploadStatus.className = 'how-to-video-upload-status error';
      uploadStatus.textContent = error.message || 'Video upload failed.';
    }finally{
      delete row.dataset.uploading;
      uploadInput.disabled = false;
      uploadInput.value = '';
    }
  });
  uploadLabel.append(uploadInput);
  uploadField.append(uploadLabel, uploadStatus, preview);

  const descriptionField = document.createElement('div');
  descriptionField.className = 'field';
  const descriptionLabel = document.createElement('label');
  descriptionLabel.textContent = 'Short description';
  const descriptionInput = document.createElement('input');
  descriptionInput.type = 'text';
  descriptionInput.className = 'how-to-video-description';
  descriptionInput.maxLength = 180;
  descriptionInput.placeholder = 'Optional';
  descriptionInput.value = video.description || '';
  descriptionField.append(descriptionLabel, descriptionInput);

  const removeButton = document.createElement('button');
  removeButton.type = 'button';
  removeButton.className = 'btn btn-danger btn-sm remove-how-to-video';
  removeButton.title = 'Remove video';
  removeButton.innerHTML = '<i class="fa-solid fa-trash"></i>';
  removeButton.addEventListener('click', ()=>{
    if(previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    row.remove();
  });

  row.append(titleField, urlField, descriptionField, uploadField, removeButton);
  editor.append(row);
  if(index === null) titleInput.focus();
}

document.getElementById('addHowToVideoBtn')?.addEventListener('click', ()=> addHowToVideoEditorRow());

document.getElementById('howToVideosForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  if(!isAllowed('edit_product')){
    setMessage('howToVideosMsg', 'err', 'You do not have permission to edit website sections.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage('howToVideosMsg', 'err', 'Backend is not configured.');
    return;
  }

  const eyebrow = document.getElementById('howToVideosEyebrow').value.trim();
  const title = document.getElementById('howToVideosTitle').value.trim();
  const enabled = document.getElementById('howToVideosEnabled').checked;
  const rows = Array.from(document.querySelectorAll('.how-to-video-row'));
  if(rows.some(row => row.dataset.uploading === 'true')){
    setMessage('howToVideosMsg', 'err', 'Wait for each video upload to finish before saving.');
    return;
  }
  const enteredVideos = rows.map((row)=>({
    title: row.querySelector('.how-to-video-title')?.value.trim() || '',
    url: row.querySelector('.how-to-video-url')?.value.trim() || '',
    description: row.querySelector('.how-to-video-description')?.value.trim() || ''
  })).filter((video)=> video.title || video.url || video.description);

  const invalidVideo = enteredVideos.find(video => video.url && !normalizeHowToVideoUrl(video.url));
  if(invalidVideo){
    setMessage('howToVideosMsg', 'err', 'That video link is not supported. Use a public HTTPS YouTube/Vimeo link or a direct MP4/WebM URL.');
    return;
  }
  if(enabled && enteredVideos.some((video)=> !video.url)){
    setMessage('howToVideosMsg', 'err', 'Every listed video needs a URL, or remove the empty row.');
    return;
  }
  const videos = enteredVideos.slice(0, 6).map(video => ({
    ...video,
    url: normalizeHowToVideoUrl(video.url)
  }));

  const button = document.getElementById('saveHowToVideosBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();
    if(existing.error) throw existing.error;
    const currentSettings = existing.data?.settings || {};
    const howToVideos = {
      enabled,
      eyebrow: eyebrow || 'Learn with Frontline',
      title: title || 'How-To Videos',
      videos
    };
    const settings = { ...currentSettings, howToVideos };
    const { error } = await supabaseClient.from('site_settings').upsert({
      id: 'storefront',
      settings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
    if(error) throw error;
    setMessage('howToVideosMsg', 'ok', 'How-To Videos saved. Refresh the storefront to see the changes.');
    logAdminActionSafe('update_how_to_videos', 'site_settings', 'storefront', howToVideos);
  }catch(error){
    setMessage('howToVideosMsg', 'err', `Could not save How-To Videos: ${error.message || 'Unknown error.'}`);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Save How-To Videos';
  }
});

document.getElementById('fridayFestForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  if(!isAllowed('edit_product')){
    setMessage('fridayFestMsg', 'err', 'You do not have permission to edit website sections.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage('fridayFestMsg', 'err', 'Backend is not configured.');
    return;
  }

  const fridayFest = {
    eyebrow: document.getElementById('fridayFestEyebrow').value.trim() || 'MEGA DEALS',
    title: document.getElementById('fridayFestTitle').value.trim() || 'FRONTLINE MEGA BUNDLES',
    confettiEnabled: document.getElementById('fridayFestConfettiEnabled').checked
  };
  const button = document.getElementById('saveFridayFestBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();
    if(existing.error) throw existing.error;
    const settings = { ...(existing.data?.settings || {}), fridayFest };
    const { error } = await supabaseClient.from('site_settings').upsert({
      id: 'storefront',
      settings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
    if(error) throw error;
    setMessage('fridayFestMsg', 'ok', 'Mega Bundles updated. Refresh the storefront to see the changes.');
    logAdminActionSafe('update_friday_fest', 'site_settings', 'storefront', fridayFest);
  }catch(error){
    setMessage('fridayFestMsg', 'err', `Could not save Mega Bundles: ${error.message || 'Unknown error.'}`);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Update Mega Bundles';
  }
});

document.getElementById('clearAdBannerMedia')?.addEventListener('click', ()=>{
  adBannerFile = null;
  adBannerMediaUrl = '';
  adBannerMediaType = '';
  document.getElementById('adBannerMedia').value = '';
  renderAdminAdBannerPreview('', '');
  clearMessage('adBannerMsg');
});

document.getElementById('adBannerForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  if(!isAllowed('edit_offer')){
    setMessage('adBannerMsg', 'err', 'You do not have permission to edit advertisements.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage('adBannerMsg', 'err', 'Backend is not configured.');
    return;
  }

  const enabled = document.getElementById('adBannerEnabled').checked;
  const title = document.getElementById('adBannerTitle').value.trim();
  const text = document.getElementById('adBannerText').value.trim();
  const link = document.getElementById('adBannerLink').value.trim();
  if(enabled && (!title || (!adBannerFile && !adBannerMediaUrl))){
    setMessage('adBannerMsg', 'err', 'Add a heading and image or video before showing the banner.');
    return;
  }

  const button = document.getElementById('saveAdBannerBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    let mediaUrl = adBannerMediaUrl;
    let mediaType = adBannerMediaType;
    if(adBannerFile){
      if(mediaType === 'video'){
        mediaUrl = await uploadVideoToStorage(adBannerFile, detectVideoContentType(adBannerFile), 'advertisements');
      }else{
        const uploaded = await uploadImageToStorage(adBannerFile, ['offer-photos', 'offers', 'product-photos', 'product-photo'], 'advertisements');
        mediaUrl = uploaded.publicUrl;
        mediaType = 'image';
      }
    }

    const existing = await supabaseClient.from('site_settings').select('settings').eq('id', 'storefront').maybeSingle();
    if(existing.error) throw existing.error;
    const currentSettings = existing.data?.settings || {};
    const settings = {
      ...currentSettings,
      advertisement: { enabled, title, text, link, mediaUrl, mediaType }
    };
    const { error } = await supabaseClient.from('site_settings').upsert({
      id:'storefront', settings, updated_at:new Date().toISOString()
    }, { onConflict:'id' });
    if(error) throw error;

    adBannerFile = null;
    adBannerMediaUrl = mediaUrl;
    adBannerMediaType = mediaType;
    renderAdminAdBannerPreview(mediaUrl, mediaType);
    document.getElementById('adBannerMedia').value = '';
    setMessage('adBannerMsg', 'ok', 'Banner saved. Refresh the storefront to see your changes.');
    logAdminActionSafe('update_advertisement_banner', 'site_settings', 'storefront', settings.advertisement);
  }catch(error){
    setMessage('adBannerMsg', 'err', `Could not save banner: ${error.message || 'Unknown error.'}`);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Save Banner';
  }
});

async function loadSiteSettings(){
  if(!supabaseClient) return;
  const { data, error } = await supabaseClient
    .from('site_settings')
    .select('settings')
    .eq('id', 'storefront')
    .maybeSingle();
  if(error){
    console.warn('Could not load site settings:', error.message);
    return;
  }
  if(data?.settings){
    applySiteSettings(data.settings);
    const savedDealProducts = data.settings.homepageDealProducts || {};
    homepageDealProducts = Object.fromEntries(ALL_HOME_PAGE_DEAL_SECTIONS.map(section=>[
      section.key,
      Array.isArray(savedDealProducts[section.key]) ? savedDealProducts[section.key].map(String) : []
    ]));
    renderHomepageDealProductPickers();
  }
}

document.getElementById('sectionForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  const messageId = 'sectionMsg';
  if(!isAllowed('edit_product')){
    setMessage(messageId, 'err', 'Your account does not have permission to edit this section.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage(messageId, 'err', 'Backend is not configured.');
    return;
  }

  const settings = {
    eyebrow: document.getElementById('sectionEyebrow').value.trim(),
    title: document.getElementById('sectionTitle').value.trim(),
    description: document.getElementById('sectionDescription').value.trim()
  };
  if(!settings.eyebrow || !settings.title){
    setMessage(messageId, 'err', 'Eyebrow and title are required.');
    return;
  }

  const button = document.getElementById('saveSectionBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();

    const currentSettings = existing?.data?.settings || {};
    const mergedSettings = {
      ...currentSettings,
      eyebrow: settings.eyebrow,
      title: settings.title,
      description: settings.description,
      popularCategories: currentSettings.popularCategories || DEFAULT_SITE_SETTINGS.popularCategories
    };

    const { error } = await supabaseClient.from('site_settings').upsert({
      id: 'storefront',
      settings: mergedSettings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
    if(error) throw error;
    setMessage(messageId, 'ok', 'Section updated. Refresh the storefront to see the change.');
    logAdminActionSafe('update_site_settings', 'site_settings', 'storefront', mergedSettings);
  }catch(error){
    const message = /row-level security|rls|permission/i.test(error.message || '')
      ? 'Supabase blocked this update. Set your user app_metadata role to admin, manager, or staff, then sign in again.'
      : `Could not save section: ${error.message}`;
    setMessage(messageId, 'err', message);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Update Section';
  }
});

document.getElementById('popularCategoriesForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  const messageId = 'popularCategoriesMsg';
  if(!isAllowed('edit_product')){
    setMessage(messageId, 'err', 'Your account does not have permission to edit this section.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage(messageId, 'err', 'Backend is not configured.');
    return;
  }

  const eyebrow = document.getElementById('popularCategoriesEyebrow').value.trim();
  const title = document.getElementById('popularCategoriesTitle').value.trim();
  if(!eyebrow || !title){
    setMessage(messageId, 'err', 'Eyebrow and title are required.');
    return;
  }

  const cards = [1,2,3,4,5].map((idx)=>({
    title: document.getElementById(`popularCategory${idx}Title`).value.trim(),
    text: document.getElementById(`popularCategory${idx}Text`).value.trim(),
    link: document.getElementById(`popularCategory${idx}Link`).value.trim(),
    image: document.getElementById(`popularCategory${idx}Image`).value.trim()
  })).filter((card)=> card.title || card.text || card.link || card.image);

  const button = document.getElementById('savePopularCategoriesBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();

    const currentSettings = existing?.data?.settings || {};
    const mergedSettings = {
      ...currentSettings,
      eyebrow: currentSettings.eyebrow || DEFAULT_SITE_SETTINGS.eyebrow,
      title: currentSettings.title || DEFAULT_SITE_SETTINGS.title,
      description: currentSettings.description || DEFAULT_SITE_SETTINGS.description,
      popularCategories: {
        eyebrow,
        title,
        cards
      }
    };

    const { error } = await supabaseClient.from('site_settings').upsert({
      id: 'storefront',
      settings: mergedSettings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });
    if(error) throw error;
    setMessage(messageId, 'ok', 'Popular Categories updated. Refresh the storefront to see the change.');
    logAdminActionSafe('update_popular_categories', 'site_settings', 'storefront', mergedSettings.popularCategories);
  }catch(error){
    const message = /row-level security|rls|permission/i.test(error.message || '')
      ? 'Supabase blocked this update. Set your user app_metadata role to admin, manager, or staff, then sign in again.'
      : `Could not save Popular Categories: ${error.message}`;
    setMessage(messageId, 'err', message);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Update Popular Categories';
  }
});

function setRequiredError(fieldId, show, text){
  const field = document.getElementById(fieldId);
  if(!field) return;
  const wrap = field.closest('.field') || document.getElementById('f'+fieldId.charAt(0).toUpperCase()+fieldId.slice(1));
  if(!wrap) return;
  wrap.classList.toggle('invalid', show);
  const err = wrap.querySelector('.error-text');
  if(err && text) err.textContent = text;
}

async function logAdminAction(action, entityType, entityId, details = null){
  if(!BACKEND_CONFIGURED || !supabaseClient) return;
  const actor = currentSession?.user || null;
  const payload = {
    action,
    entity_type: entityType,
    entity_id: entityId ? String(entityId) : null,
    actor_user_id: actor?.id || null,
    actor_email: actor?.email || null,
    details: details || {}
  };
  const { error } = await supabaseClient.from('admin_audit_logs').insert(payload);
  if(error) throw error;
}

function logAdminActionSafe(action, entityType, entityId, details = null){
  logAdminAction(action, entityType, entityId, details).catch((err)=>{
    console.warn('Audit log insert failed:', err?.message || err);
  });
}

function isAllowed(action){
  if(currentUserRole === 'admin') return true;
  if(currentUserRole === 'manager') return true;
  if(currentUserRole === 'staff') return ['view','edit_product','edit_offer'].includes(action);
  return ['view'].includes(action);
}

function getProductPermissionGuidance(stage){
  if(!currentUserRole){
    return 'Your account has no recognized App Metadata role. Set app_metadata.role to staff, manager, or admin in Supabase Authentication > Users, then sign out and back in.';
  }
  if(stage === 'photo upload'){
    return 'Supabase denied the product photo upload. Run admin2/security_hardening.sql in the SQL Editor for this project, and confirm the media_staff_insert Storage policy and authenticated Storage grants are present.';
  }
  return 'Supabase denied the product database write. Run admin2/rls_policies.sql in the SQL Editor for this project, and confirm the products_staff_insert/products_staff_update policies and authenticated table grants are present.';
}

const localProductImages = [];
function resolveProductImage(product, fallback){
  const text = `${product?.name || ''} ${product?.slug || ''}`;
  return localProductImages.find(item => item.match.test(text))?.image || fallback || '';
}

function resolveCatalogueImageUrl(imageFile){
  return `${STOREFRONT_ASSET_PREFIX}products/catalogue/${imageFile}`;
}

function resolveRole(session){
  const role = String(session?.user?.app_metadata?.role || '').trim().toLowerCase();
  return ['admin', 'manager', 'staff'].includes(role) ? role : '';
}

function formatSessionExpiry(session){
  const exp = session?.expires_at;
  if(!exp) return '�';
  return new Date(exp * 1000).toLocaleString();
}

function updateProfile(session){
  const email = session?.user?.email || 'staff@frontline.co.ke';
  const first = (email[0] || 'S').toUpperCase();
  const role = resolveRole(session);
  currentUserRole = role;
  document.getElementById('whoami').textContent = email;
  document.getElementById('profileEmail').textContent = email;
  document.getElementById('profileRole').textContent = `Role: ${role || 'unassigned'}`;
  document.getElementById('roleBadge').textContent = `Role: ${role || 'unassigned'}`;
  document.getElementById('profileInitial').textContent = first;
  document.getElementById('profileAvatar').textContent = first;
  document.getElementById('lastLogin').textContent = new Date().toLocaleString();
  document.getElementById('sessionExpiry').textContent = formatSessionExpiry(session);
}

function applyRolePermissions(){
  const productReadOnly = !isAllowed('edit_product');
  document.querySelectorAll('#productForm input, #productForm select, #productForm textarea, #productForm button').forEach(el=>{
    if(el.id === 'cancelEditBtn') return;
    el.disabled = productReadOnly;
  });
  if(productReadOnly){
    document.getElementById('saveBtn').classList.add('hidden');
  }else{
    document.getElementById('saveBtn').classList.remove('hidden');
  }

  const offersReadOnly = !isAllowed('edit_offer');
  document.querySelectorAll('#offerForm input, #offerForm select, #offerForm textarea, #offerForm button').forEach(el=>{
    if(el.id === 'cancelOfferEditBtn') return;
    el.disabled = offersReadOnly;
  });
  if(offersReadOnly){
    document.getElementById('saveOfferBtn').classList.add('hidden');
    showToast('err','Read-only role: offer editing is disabled.');
  }else{
    document.getElementById('saveOfferBtn').classList.remove('hidden');
  }

  const deleteLeadsBtn = document.getElementById('deleteFilteredLeadsBtn');
  if(deleteLeadsBtn){
    deleteLeadsBtn.classList.toggle('hidden', !isAllowed('delete_lead'));
  }
}

function setTheme(theme){
  document.body.classList.toggle('theme-dark', theme === 'dark');
  localStorage.setItem('frontline_theme', theme);
  const dark = theme === 'dark';
  document.getElementById('quickTheme').checked = dark;
  document.getElementById('themeBtn').innerHTML = dark ? '<i class="fa-regular fa-sun"></i>' : '<i class="fa-regular fa-moon"></i>';
}

function initTheme(){
  const saved = localStorage.getItem('frontline_theme') || 'light';
  setTheme(saved);
}

function statusBadge(status){
  if(status === 'In Stock') return '<span class="badge badge-ok">In Stock</span>';
  if(status === 'Low Stock') return '<span class="badge badge-warn">Low Stock</span>';
  return '<span class="badge badge-soon">Pre-Order</span>';
}

function parsePrice(v){ return Number(v || 0) || 0; }

function escapeHtml(v){
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(v){
  return escapeHtml(v).replace(/`/g, '&#96;');
}

function safeImageUrl(url){
  const raw = String(url || '').trim();
  if(!raw) return '';
  if(/^data:image\//i.test(raw)) return raw;
  try{
    const parsed = new URL(raw, `${window.location.origin}/`);
    if(parsed.origin === window.location.origin){
      parsed.pathname = parsed.pathname
        .replace(/^\/admin\/assets\//i, '/assets/')
        .replace(/^\/index_24\/assets\//i, '/assets/')
        .replace(/^\/index_24\/products\//i, '/products/')
        .replace(/^\/index_24\/gallery-images\//i, '/gallery-images/');
    }
    if(parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
  }catch(_err){
    return '';
  }
  return '';
}

function parseKesPrice(v){
  if(v === null || v === undefined) return 0;
  const numeric = String(v).replace(/[^0-9.]/g, '');
  return Number(numeric || 0) || 0;
}

function extractArrayLiteral(source, marker){
  const markerIndex = source.indexOf(marker);
  if(markerIndex === -1) return null;

  const start = source.indexOf('[', markerIndex);
  if(start === -1) return null;

  let depth = 0;
  let inString = false;
  let stringQuote = '';
  let escaped = false;

  for(let i = start; i < source.length; i++){
    const ch = source[i];

    if(inString){
      if(escaped){
        escaped = false;
      }else if(ch === '\\'){
        escaped = true;
      }else if(ch === stringQuote){
        inString = false;
      }
      continue;
    }

    if(ch === '"' || ch === "'"){
      inString = true;
      stringQuote = ch;
      continue;
    }

    if(ch === '['){
      depth++;
    }else if(ch === ']'){
      depth--;
      if(depth === 0){
        return source.slice(start, i + 1);
      }
    }
  }

  return null;
}

function parseArrayLiteral(literal, label){
  let normalized = '';
  let inString = false;
  let escaped = false;

  for(let i = 0; i < literal.length; i++){
    const ch = literal[i];
    if(inString){
      normalized += ch;
      if(escaped){
        escaped = false;
      }else if(ch === '\\'){
        escaped = true;
      }else if(ch === '"'){
        inString = false;
      }
      continue;
    }

    if(ch === '"'){
      inString = true;
      normalized += ch;
    }else if(ch === ','){
      let next = i + 1;
      while(/\s/.test(literal[next] || '') && next < literal.length) next++;
      if(literal[next] !== ']') normalized += ch;
    }else{
      normalized += ch;
    }
  }

  try{
    const rows = JSON.parse(normalized);
    if(!Array.isArray(rows)) throw new Error('Expected an array.');
    return rows;
  }catch(err){
    throw new Error(`Could not parse ${label} as product data: ${err.message}`);
  }
}

function mapIndexProductsToPayload(productsArray, cordlessArray){
  const payload = [];

  for(const p of productsArray || []){
    if(!Array.isArray(p) || p.length < 10) continue;
    payload.push({
      name: String(p[3] || '').trim(),
      slug: String(p[7] || '').trim(),
      brand_display: String(p[1] || '').trim(),
      brand_key: String(p[0] || '').trim().toLowerCase(),
      model_type: String(p[2] || '').trim(),
      category: String(p[4] || '').trim(),
      price: parseKesPrice(p[6]),
      availability: String(p[8] || 'In Stock').trim() || 'In Stock',
      description: String(p[5] || '').trim(),
      image_url: resolveProductImage({name: p[3], slug: p[7]}, String(p[9] || '').trim()),
      colors: '',
      sizes: '',
      size_prices: ''
    });
  }

  for(const p of cordlessArray || []){
    if(!Array.isArray(p) || p.length < 7) continue;
    payload.push({
      name: String(p[2] || '').trim(),
      slug: String(p[5] || '').trim(),
      brand_display: String(p[1] || '').trim(),
      brand_key: String(p[0] || '').trim().toLowerCase(),
      model_type: String(p[2] || '').trim(),
      category: String(p[3] || '').trim(),
      price: 0,
      availability: 'In Stock',
      description: String(p[4] || '').trim(),
      image_url: resolveProductImage({name: p[2], slug: p[5]}, String(p[6] || '').trim()),
      colors: '',
      sizes: '',
      size_prices: ''
    });
  }

  return payload.filter(p => p.name && p.slug && p.category);
}

function mapCatalogueProductsToPayload(catalogueRows){
  if(!Array.isArray(catalogueRows)){
    throw new Error('Product catalogue JSON must contain an array.');
  }

  return catalogueRows.map((row, index)=>{
    if(!row || typeof row !== 'object' || Array.isArray(row)){
      throw new Error(`Invalid product catalogue record at row ${index + 1}.`);
    }

    const name = String(row.name || '').trim();
    const slug = String(row.slug || '').trim();
    const brand = String(row.brand || '').trim();
    const category = String(row.category || '').trim();
    const imageFile = String(row.image_file || '').trim();
    if(!name || !slug || !brand || !category || !imageFile){
      throw new Error(`Product catalogue record ${index + 1} is missing a name, slug, brand, category, or image.`);
    }
    if(/[\\/]/.test(imageFile) || imageFile === '.' || imageFile === '..'){
      throw new Error(`Product catalogue record ${index + 1} has an invalid image filename.`);
    }

    return {
      name,
      slug,
      brand_display: brand,
      brand_key: String(row.brand_key || brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')),
      model_type: String(row.model_type || ''),
      category,
      price: parseKesPrice(row.price_KES),
      availability: String(row.availability || 'Check availability'),
      description: String(row.description || 'Price and availability are confirmed on request.'),
      image_url: resolveProductImage({name, slug}, resolveCatalogueImageUrl(imageFile)),
      colors: String(row.colors || ''),
      sizes: String(row.sizes || ''),
      size_prices: String(row.size_prices || '')
    };
  });
}

function setImportStatus(text, tone){
  const el = document.getElementById('importStatus');
  if(!el) return;
  el.className = `import-status${tone ? ' ' + tone : ''}`;
  el.textContent = text;
}

function pickImportFile(kind){
  return new Promise((resolve, reject)=>{
    const isCatalogue = kind === 'catalogue';
    const input = document.getElementById(isCatalogue ? 'catalogueImportFile' : 'indexImportFile');
    const button = document.getElementById(isCatalogue ? 'chooseCatalogueFileBtn' : 'chooseIndexFileBtn');
    if(!input || !button){
      reject(new Error('Import file picker is unavailable.'));
      return;
    }

    input.value = '';
    const cleanup = ()=>{
      input.onchange = null;
      input.oncancel = null;
      button.onclick = null;
      button.classList.add('hidden');
    };
    input.onchange = ()=>{
      const file = input.files && input.files[0];
      if(!file){
        cleanup();
        reject(new Error('No file selected.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = ()=>{
        cleanup();
        resolve(String(reader.result || ''));
      };
      reader.onerror = ()=>{
        cleanup();
        reject(new Error(`Could not read ${file.name}.`));
      };
      reader.readAsText(file);
    };
    input.oncancel = ()=>{
      cleanup();
      const error = new Error('File selection cancelled.');
      error.name = 'AbortError';
      reject(error);
    };
    button.onclick = ()=> input.click();
    button.classList.remove('hidden');
  });
}

async function readIndexSourceForImport(){
  setImportStatus('Reading storefront products...', '');
  for(const path of ['../index_24.js', '../index_24/index_24.js']){
    try{
      const response = await fetchWithTimeout(path, { cache: 'no-store' }, 10000);
      if(response.ok) return await response.text();
      console.info(`Could not read storefront script at ${path}: request failed with ${response.status}.`);
    }catch(err){
      console.info(`Could not read storefront script at ${path}.`, err);
    }
  }

  console.info('Could not auto-read the storefront script; requesting a manual file selection.');
  setImportStatus('Automatic access unavailable. Choose index_24.js to continue.', '');
  return await pickImportFile('index');
}

async function readCatalogueForImport(required){
  if(!required) return [];

  setImportStatus('Reading product catalogue...', '');
  for(const path of ['../products/catalogue.json', '../index_24/products/catalogue.json']){
    let response;
    try{
      response = await fetchWithTimeout(path, { cache: 'no-store' }, 12000);
    }catch(err){
      console.info(`Could not read product catalogue at ${path}.`, err);
      continue;
    }
    if(!response.ok){
      console.info(`Could not read product catalogue at ${path}: request failed with ${response.status}.`);
      continue;
    }
    let rows;
    try{
      rows = await response.json();
    }catch(err){
      throw new Error(`Could not parse product catalogue at ${path}: ${err.message}`);
    }
    if(!Array.isArray(rows)) throw new Error('Product catalogue JSON must contain an array.');
    return rows;
  }

  console.info('Could not auto-read the product catalogue; requesting a manual file selection.');
  setImportStatus('Choose products/catalogue.json to import the full catalogue.', '');
  const source = await pickImportFile('catalogue');
  let rows;
  try{
    rows = JSON.parse(source);
  }catch(_err){
    throw new Error('The selected catalogue file is not valid JSON.');
  }
  if(!Array.isArray(rows)) throw new Error('Product catalogue JSON must contain an array.');
  return rows;
}

async function importProductsFromIndex(){
  if(!BACKEND_CONFIGURED || !supabaseClient){
    showToast('err','Backend not configured yet.');
    return;
  }

  if(!isAllowed('edit_product')){
    showToast('err','You do not have permission to import products.');
    return;
  }

  const proceed = await confirmAction(
    'Import products from index_24.js',
    'This will add new products and update existing ones by slug. Continue?',
    { okText:'Import', okTone:'primary' }
  );
  if(!proceed) return;

  const btn = document.getElementById('importIndexBtn');
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Importing...';
  setImportStatus('Starting import...', '');
  let importStage = 'reading storefront files';

  try{
    const source = await readIndexSourceForImport();
    importStage = 'parsing storefront products';
    setImportStatus('Parsing products...', '');
    const productsLiteral =
      extractArrayLiteral(source, 'let products =') ||
      extractArrayLiteral(source, 'const products =');
    const cordlessLiteral =
      extractArrayLiteral(source, 'let cordlessProducts =') ||
      extractArrayLiteral(source, 'const cordlessProducts =');

    if(!productsLiteral){
      throw new Error('Could not find products array in index_24.js.');
    }

    const productsArray = parseArrayLiteral(productsLiteral, 'products');
    const cordlessArray = cordlessLiteral ? parseArrayLiteral(cordlessLiteral, 'cordless products') : [];

    const mapped = mapIndexProductsToPayload(productsArray, cordlessArray);
    importStage = 'reading catalogue';
    const catalogueRows = await readCatalogueForImport(source.includes('loadCatalogueProducts'));
    mapped.push(...mapCatalogueProductsToPayload(catalogueRows));
    if(!mapped.length){
      throw new Error('No valid products found to import.');
    }
    setImportStatus(`Parsed ${mapped.length} records`, '');

    const dedupedMap = new Map();
    mapped.forEach(item => dedupedMap.set(item.slug, item));
    const deduped = [...dedupedMap.values()];
    importStage = 'checking existing products';
    setImportStatus(`Comparing ${deduped.length} slugs...`, '');

    const { data: existingRows, error: existingErr } = await supabaseClient
      .from('products')
      .select('id,slug');
    if(existingErr) throw existingErr;

    const bySlug = new Map((existingRows || []).map(r => [r.slug, r.id]));
    const toInsert = [];
    const toUpdate = [];

    deduped.forEach(item => {
      const id = bySlug.get(item.slug);
      if(id){
        toUpdate.push({ id, ...item });
      }else{
        toInsert.push(item);
      }
    });

    importStage = 'saving new products';
    setImportStatus(`Saving ${toInsert.length} new, ${toUpdate.length} updates...`, '');

    if(toInsert.length){
      const { error } = await supabaseClient.from('products').insert(toInsert);
      if(error) throw error;
    }

    importStage = 'updating existing products';
    for(const row of toUpdate){
      const { id, ...payload } = row;
      const { error } = await supabaseClient.from('products').update(payload).eq('id', id);
      if(error) throw error;
    }

    showToast('ok', `Imported ${deduped.length} products (${toInsert.length} new, ${toUpdate.length} updated).`);
    setImportStatus(`Done: ${deduped.length} imported`, 'ok');
    loadProducts();
  }catch(err){
    if(err.name === 'AbortError'){
      setImportStatus('Import cancelled.', '');
    }else{
      const errorMessage = err?.message || String(err) || 'Unknown error.';
      showToast('err', `Import failed during ${importStage}: ${errorMessage}`);
      setImportStatus(`Import failed during ${importStage}: ${errorMessage}`, 'err');
    }
  }finally{
    btn.disabled = false;
    btn.innerHTML = original;
  }
}

function skeletonRows(colspan = 6, count = 5){
  return Array.from({length:count}).map(()=>`<tr class="skeleton-row"><td colspan="${colspan}"><div class="skeleton"></div></td></tr>`).join('');
}

function setUploadStatus(mode, text){
  const wrap = document.getElementById('uploadStatus');
  if(!wrap) return;
  if(!mode){
    wrap.className = 'upload-status';
    wrap.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span id="uploadStatusText"></span>';
    return;
  }
  wrap.className = `upload-status show${mode === 'done' ? ' done' : ''}`;
  wrap.innerHTML = mode === 'done'
    ? '<i class="fa-solid fa-circle-check"></i><span id="uploadStatusText"></span>'
    : '<i class="fa-solid fa-spinner fa-spin"></i><span id="uploadStatusText"></span>';
  document.getElementById('uploadStatusText').textContent = text;
}

function setOfferUploadStatus(mode, text){
  const wrap = document.getElementById('offerUploadStatus');
  if(!wrap) return;
  if(!mode){
    wrap.className = 'upload-status';
    wrap.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i><span id="offerUploadStatusText"></span>';
    return;
  }
  wrap.className = `upload-status show${mode === 'done' ? ' done' : ''}`;
  wrap.innerHTML = mode === 'done'
    ? '<i class="fa-solid fa-circle-check"></i><span id="offerUploadStatusText"></span>'
    : '<i class="fa-solid fa-spinner fa-spin"></i><span id="offerUploadStatusText"></span>';
  document.getElementById('offerUploadStatusText').textContent = text;
}

function isSupportedImageFile(file){
  return file instanceof Blob && file.size > 0;
}

async function isHeicImageFile(file){
  if(/heic|heif/i.test(`${file.type || ''} ${file.name || ''}`)) return true;
  try{
    const header = String.fromCharCode(...new Uint8Array(await file.slice(0, 32).arrayBuffer())).toLowerCase();
    return /ftyp(?:heic|heix|hevc|hevx)/.test(header) || (/ftypmif1/.test(header) && !/avif/.test(header));
  }catch(_err){
    return false;
  }
}

async function prepareImage(file, maxSize = 1200, quality = getImageUploadQuality()){
  if(!file || !isSupportedImageFile(file)) throw new Error('Choose a valid image file.');

  let blob = file;
  const isHeic = await isHeicImageFile(file);
  if(isHeic){
    try{
      blob = await convertHeicToJpeg(file, quality);
    }catch(_err){
      blob = file;
    }
    if(!(blob instanceof Blob)) blob = file;
  }

  let bitmap = null;
  let image = null;
  let width = 0;
  let height = 0;
  if(typeof window.createImageBitmap === 'function'){
    try{
      bitmap = await createImageBitmap(blob, { imageOrientation:'from-image' });
      width = bitmap.width;
      height = bitmap.height;
    }catch(_err){}
  }

  if(!bitmap){
    const objectUrl = URL.createObjectURL(blob);
    try{
      image = new Image();
      image.src = objectUrl;
      if(typeof image.decode === 'function'){
        await image.decode();
      }else{
        await new Promise((resolve, reject)=>{
          image.onload = resolve;
          image.onerror = ()=> reject(new Error('Could not read this image. Try a different photo.'));
        });
      }
      width = image.naturalWidth;
      height = image.naturalHeight;
    }catch(_err){
      throw new Error('Could not read this image. Try a JPG, PNG, or WebP photo.');
    }finally{
      URL.revokeObjectURL(objectUrl);
    }
  }

  if(!width || !height) throw new Error('Could not read this image. Try a different photo.');
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if(!ctx){
    bitmap?.close?.();
    throw new Error('Could not prepare the image in this browser.');
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap || image, 0, 0, canvas.width, canvas.height);
  bitmap?.close?.();

  const jpegBlob = await new Promise((resolve, reject)=>{
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('Could not compress image.')), 'image/jpeg', quality);
  });
  const baseName = file.name.replace(/\.[^.]+$/, '') || 'product-image';
  return new File([jpegBlob], `${baseName}.jpg`, { type: 'image/jpeg' });
}

async function createImagePreviewUrl(file){
  if(!isSupportedImageFile(file)) return '';

  return new Promise((resolve, reject)=>{
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

async function uploadImageToStorage(file, bucketCandidates, folder = ''){
  const prefix = folder ? `${folder.replace(/\/+$/, '')}/` : '';
  const path = `${prefix}${Date.now()}-${Math.random().toString(36).slice(2,8)}.jpg`;
  const uploadErrors = [];

  for(const bucketName of bucketCandidates){
    const { error } = await supabaseClient.storage.from(bucketName).upload(path, file, { cacheControl:'3600', contentType:'image/jpeg', upsert:false });
    if(error){
      uploadErrors.push(`${bucketName}: ${error.message || 'Upload failed.'}`);
      continue;
    }
    const { data } = supabaseClient.storage.from(bucketName).getPublicUrl(path);
    if(data?.publicUrl) return { file, publicUrl: data.publicUrl };
    throw new Error('Image uploaded, but no public URL was returned.');
  }
  throw new Error(`Could not upload image to any configured Storage bucket (${uploadErrors.join(' | ')}).`);
}

function showBoot(show, text){
  const boot = document.getElementById('bootScreen');
  const label = document.getElementById('bootText');
  if(text) label.textContent = text;
  boot.classList.toggle('hidden', !show);
}

function showLogin(){
  document.getElementById('dashboard').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  showBoot(false);
}

function updateAnalytics(){
  const totalProducts = allProducts.length;
  const inStock = allProducts.filter(p=>p.availability === 'In Stock').length;
  const lowStock = allProducts.filter(p=>p.availability === 'Low Stock').length;
  const preOrder = allProducts.filter(p=>p.availability === 'Pre-Order').length;
  const leadsCount = allLeads.length;
  const categories = new Set(allProducts.map(p => (p.category || '').trim()).filter(Boolean)).size;

  const setText = (id, value)=>{
    const el = document.getElementById(id);
    if(el) el.textContent = value;
  };

  setText('statTotalProducts', totalProducts);
  setText('statInStock', inStock);
  setText('statLowStock', lowStock);
  setText('statPreOrder', preOrder);
  setText('statCategories', categories);
  setText('statEnquiries', leadsCount);
  setText('prodCountSide', totalProducts);
  setText('notifCount', Math.min(12, leadsCount + 2));
}

/* ---------- modal confirm ---------- */
let confirmResolve = null;
function confirmAction(title, text, options = {}){
  const { okText = 'Delete', okTone = 'danger' } = options;
  const modal = document.getElementById('confirmModal');
  const okBtn = document.getElementById('confirmOk');
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmText').textContent = text;
  okBtn.textContent = okText;
  okBtn.className = okTone === 'primary' ? 'btn btn-primary' : 'btn btn-danger';
  modal.classList.add('show');
  return new Promise(resolve=>{ confirmResolve = resolve; });
}
function closeConfirm(val){
  document.getElementById('confirmModal').classList.remove('show');
  const okBtn = document.getElementById('confirmOk');
  okBtn.textContent = 'Delete';
  okBtn.className = 'btn btn-danger';
  if(confirmResolve){ confirmResolve(val); confirmResolve = null; }
}
document.getElementById('confirmCancel').addEventListener('click', ()=> closeConfirm(false));
document.getElementById('confirmOk').addEventListener('click', ()=> closeConfirm(true));
document.getElementById('confirmModal').addEventListener('click', (e)=>{ if(e.target.id === 'confirmModal') closeConfirm(false); });

/* ---------- auth ---------- */
async function checkSession(){
  initTheme();
  showBoot(true, 'Checking your session...');

  if(!BACKEND_CONFIGURED){
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('dashboard').style.display = 'block';
    document.getElementById('configBanner').classList.remove('hidden');
    document.getElementById('prodTableBody').innerHTML = skeletonRows(6);
    document.getElementById('offersTableBody').innerHTML = skeletonRows(6);
    document.getElementById('leadsTableBody').innerHTML = skeletonRows(7);
    showBoot(false);
    showToast('err','Backend not configured.');
    return;
  }

  if(SUPABASE_LOAD_ERROR){
    showLogin();
    setMessage('loginMsg','err', SUPABASE_LOAD_ERROR);
    return;
  }

  try{
    const { data, error } = await supabaseClient.auth.getSession();
    if(error) throw error;
    if(data.session){
      currentSession = data.session;
      showDashboard(data.session);
      return;
    }
    showLogin();
  }catch(err){
    if(isJwtError(err)) await clearInvalidSession();
    showLogin();
    setMessage('loginMsg', 'err', getAuthErrorMessage(err));
  }
}

function isJwtError(error){
  return /invalid jwt|jwt expired|token is expired|refresh token/i.test(error?.message || '');
}

function getAuthErrorMessage(error){
  if(isJwtError(error)) return 'Your session expired. Please sign in again.';
  return 'Could not reach Supabase: ' + (error?.message || 'Unknown authentication error.');
}

async function clearInvalidSession(){
  try{
    await supabaseClient?.auth.signOut({ scope: 'local' });
  }catch(signOutError){
    console.warn('Could not clear the expired local session:', signOutError?.message || signOutError);
  }
  currentSession = null;
}

function showDashboard(session){
  currentSession = session;
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('dashboard').style.display = 'block';
  showBoot(false);
  updateProfile(session);
  applyRolePermissions();
  if(!currentUserRole){
    showToast('err', 'No recognized App Metadata role is assigned. Ask a Supabase admin to set app_metadata.role, then sign out and back in.');
  }
  applySiteSettings();
  loadSiteSettings();
  loadProducts();
  loadOffers();
  loadLeads();
}

function registerAuthStateListener(){
  if(!BACKEND_CONFIGURED || !supabaseClient) return;
  authSubscription?.unsubscribe();
  const { data } = supabaseClient.auth.onAuthStateChange((event, session)=>{
    if(event === 'SIGNED_OUT'){
      showToast('err','Session ended. Please sign in again.');
      setTimeout(()=> window.location.reload(), 700);
      return;
    }
    if(!session) return;
    currentSession = session;
    updateProfile(session);
  });
  authSubscription = data.subscription;
}

document.getElementById('loginForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  clearMessage('loginMsg');

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  setRequiredError('loginEmail', !email || !email.includes('@'));
  setRequiredError('loginPassword', !password);
  if(!email || !password || !email.includes('@')) return;

  if(!BACKEND_CONFIGURED){
    setMessage('loginMsg','err','Backend not configured.');
    return;
  }

  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing In...';

  try{
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if(error){ setMessage('loginMsg','err', error.message); return; }
    if(!data.session){
      setMessage('loginMsg', 'err', 'Sign-in succeeded but no session was returned. Please try again.');
      return;
    }
    showDashboard(data.session);
    showToast('ok','Signed in successfully.');
  }catch(err){
    setMessage('loginMsg','err', 'Something went wrong: ' + err.message);
  }finally{
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign In';
  }
});

document.getElementById('logoutBtn').addEventListener('click', async ()=>{
  if(BACKEND_CONFIGURED && supabaseClient){
    await supabaseClient.auth.signOut();
  }
  window.location.reload();
});

/* ---------- navigation ---------- */
function switchTab(tab){
  document.querySelectorAll('.tab-btn').forEach(b=> b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.nav-btn[data-tab]').forEach(b=> b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach(p=> p.classList.toggle('active', p.id === 'tab-'+tab));
  const labels = { products:'Products', offers:'Advertisements', videos:'How-To Videos', leads:'Enquiries' };
  document.getElementById('crumbCurrent').textContent = labels[tab] || 'Products';
}

document.querySelectorAll('.tab-btn').forEach(btn=> btn.addEventListener('click', ()=> switchTab(btn.dataset.tab)));
document.querySelectorAll('.nav-btn[data-tab]').forEach(btn=> btn.addEventListener('click', ()=> switchTab(btn.dataset.tab)));

const closeSidebar = ()=> document.body.classList.remove('sidebar-open');
const toggleSidebar = ()=> document.body.classList.toggle('sidebar-open');

document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);
document.getElementById('sidebarScrim').addEventListener('click', closeSidebar);
document.querySelectorAll('.nav-btn[data-tab]').forEach(btn=> btn.addEventListener('click', ()=>{
  if(window.innerWidth <= 960) closeSidebar();
}));
window.addEventListener('resize', ()=>{
  if(window.innerWidth > 960) closeSidebar();
});
document.addEventListener('keydown', (e)=>{
  if(e.key === 'Escape') closeSidebar();
});

document.getElementById('themeBtn').addEventListener('click', ()=> setTheme(document.body.classList.contains('theme-dark') ? 'light' : 'dark'));
document.getElementById('quickTheme').addEventListener('change', (e)=> setTheme(e.target.checked ? 'dark' : 'light'));
document.getElementById('notifBtn').addEventListener('click', ()=> showToast('ok','No critical notifications right now.'));

/* ---------- form helpers ---------- */
document.getElementById('pCategory').addEventListener('change', (e)=>{
  document.getElementById('pCategoryOther').classList.toggle('hidden', e.target.value !== '__other__');
});

document.getElementById('pName').addEventListener('input', (e)=>{
  const slugField = document.getElementById('pSlug');
  if(slugField.dataset.touched) return;
  slugField.value = e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/(^-+|-+$)/g,'');
});
document.getElementById('pSlug').addEventListener('input', (e)=>{ e.target.dataset.touched = '1'; });

document.getElementById('pPhoto').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;

  try{
    setUploadStatus('loading', 'Preparing image...');
    const preparedFile = await prepareImage(file);
    editingPhotoFile = preparedFile;
    setUploadStatus('loading', `Selected ${preparedFile.name}`);
    const previewUrl = await createImagePreviewUrl(preparedFile);
    if(!previewUrl) throw new Error('Could not create an image preview.');
    document.getElementById('photoPreview').innerHTML = `<img src="${previewUrl}" alt="preview">`;
    setUploadStatus('done', 'Image ready for upload.');
  }catch(error){
    e.target.value = '';
    editingPhotoFile = null;
    setUploadStatus(null);
    showToast('err', error.message || 'Could not prepare this image.');
  }
});

function bindPopularCategoryUpload(inputId, previewId, textId){
  const inputEl = document.getElementById(inputId);
  const previewEl = document.getElementById(previewId);
  const textEl = document.getElementById(textId);
  if(!inputEl || !previewEl || !textEl) return;

  inputEl.addEventListener('change', async (e)=>{
    const file = e.target.files?.[0];
    if(!file) return;

    if(!BACKEND_CONFIGURED || !supabaseClient || !isAllowed('edit_product')){
      e.target.value = '';
      showToast('err', 'You need an active admin connection to upload this image.');
      return;
    }

    inputEl.disabled = true;
    try{
      const preparedFile = await prepareImage(file);
      const { file: uploadedFile, publicUrl } = await uploadImageToStorage(preparedFile, ['product-photos', 'product-photo'], 'popular-categories');
      const previewUrl = await createImagePreviewUrl(uploadedFile);
      previewEl.innerHTML = `<img src="${previewUrl}" alt="preview">`;
      textEl.value = publicUrl;
      const select = document.getElementById(`${textId.replace('Image','')}ImageSelect`);
      if(select) select.value = '';
      showToast('ok', 'Image optimized and uploaded. Save the card to publish it.');
    }catch(error){
      showToast('err', error.message || 'Could not upload category image.');
    }finally{
      inputEl.disabled = false;
      inputEl.value = '';
    }
  });

  textEl.addEventListener('input', ()=>{
    const value = textEl.value.trim();
    const imgUrl = safeImageUrl(value);
    previewEl.innerHTML = imgUrl ? `<img src="${escapeAttr(imgUrl)}" alt="preview">` : '<i class="fa-solid fa-image"></i>';
  });
}

function bindPopularCategoryImageSelect(selectId, imageId, previewId){
  const selectEl = document.getElementById(selectId);
  const imageEl = document.getElementById(imageId);
  const previewEl = document.getElementById(previewId);
  if(!selectEl || !imageEl || !previewEl) return;

  selectEl.addEventListener('change', ()=>{
    const value = selectEl.value.trim();
    imageEl.value = value;
    const imgUrl = safeImageUrl(value);
    previewEl.innerHTML = imgUrl ? `<img src="${escapeAttr(imgUrl)}" alt="preview">` : '<i class="fa-solid fa-image"></i>';
  });
}

async function savePopularCategoryCard(index){
  if(!supabaseClient || !BACKEND_CONFIGURED){
    showToast('err', 'Backend is not configured.');
    return;
  }

  const eyebrow = document.getElementById('popularCategoriesEyebrow')?.value.trim() || DEFAULT_SITE_SETTINGS.popularCategories.eyebrow;
  const title = document.getElementById('popularCategoriesTitle')?.value.trim() || DEFAULT_SITE_SETTINGS.popularCategories.title;

  const cards = [1,2,3,4,5].map((idx)=>({
    title: document.getElementById(`popularCategory${idx}Title`)?.value.trim() || '',
    text: document.getElementById(`popularCategory${idx}Text`)?.value.trim() || '',
    link: document.getElementById(`popularCategory${idx}Link`)?.value.trim() || '',
    image: document.getElementById(`popularCategory${idx}Image`)?.value.trim() || ''
  }));

  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();

    const currentSettings = existing?.data?.settings || {};
    const mergedSettings = {
      ...currentSettings,
      eyebrow: currentSettings.eyebrow || DEFAULT_SITE_SETTINGS.eyebrow,
      title: currentSettings.title || DEFAULT_SITE_SETTINGS.title,
      description: currentSettings.description || DEFAULT_SITE_SETTINGS.description,
      popularCategories: {
        eyebrow,
        title,
        cards
      }
    };

    const { error } = await supabaseClient.from('site_settings').upsert({
      id: 'storefront',
      settings: mergedSettings,
      updated_at: new Date().toISOString()
    }, { onConflict: 'id' });

    if(error) throw error;
    showToast('ok', `Card ${index} saved.`);
    logAdminActionSafe('update_popular_category_card', 'site_settings', 'storefront', { cardIndex: index, data: mergedSettings.popularCategories.cards[index - 1] });
  }catch(error){
    const message = /row-level security|rls|permission/i.test(error.message || '')
      ? 'Supabase blocked this update. Set your user app_metadata role to admin, manager, or staff, then sign in again.'
      : `Could not save card ${index}: ${error.message}`;
    showToast('err', message);
  }
}

function bindPopularCategoryActionButtons(){
  document.querySelectorAll('[data-popular-card-save]').forEach((button)=>{
    button.addEventListener('click', async ()=>{
      const idx = Number(button.dataset.popularCardSave);
      await savePopularCategoryCard(idx);
    });
  });

  document.querySelectorAll('[data-popular-image-update]').forEach((button)=>{
    button.addEventListener('click', async ()=>{
      const idx = Number(button.dataset.popularImageUpdate);
      const imageInput = document.getElementById(`popularCategory${idx}Image`);
      if(!imageInput) return;
      const value = imageInput.value.trim();
      const preview = document.getElementById(`popularCategory${idx}Preview`);
      if(!value){
        showToast('err', 'Choose an image first.');
        return;
      }
      const imgUrl = safeImageUrl(value);
      if(preview) preview.innerHTML = imgUrl ? `<img src="${escapeAttr(imgUrl)}" alt="preview">` : '<i class="fa-solid fa-image"></i>';
      await savePopularCategoryCard(idx);
    });
  });

  document.querySelectorAll('[data-popular-image-clear]').forEach((button)=>{
    button.addEventListener('click', async ()=>{
      const idx = Number(button.dataset.popularImageClear);
      const imageInput = document.getElementById(`popularCategory${idx}Image`);
      const preview = document.getElementById(`popularCategory${idx}Preview`);
      const select = document.getElementById(`popularCategory${idx}ImageSelect`);
      if(imageInput) imageInput.value = '';
      if(select) select.value = '';
      if(preview) preview.innerHTML = '<i class="fa-solid fa-image"></i>';
      await savePopularCategoryCard(idx);
    });
  });

  document.querySelectorAll('[data-popular-image-reset]').forEach((button)=>{
    button.addEventListener('click', async ()=>{
      const idx = Number(button.dataset.popularImageReset);
      const defaultImage = DEFAULT_SITE_SETTINGS.popularCategories.cards?.[idx - 1]?.image || '';
      const imageInput = document.getElementById(`popularCategory${idx}Image`);
      const preview = document.getElementById(`popularCategory${idx}Preview`);
      const select = document.getElementById(`popularCategory${idx}ImageSelect`);
      if(imageInput) imageInput.value = defaultImage;
      if(select) select.value = defaultImage;
      const imgUrl = safeImageUrl(defaultImage);
      if(preview) preview.innerHTML = imgUrl ? `<img src="${escapeAttr(imgUrl)}" alt="preview">` : '<i class="fa-solid fa-image"></i>';
      await savePopularCategoryCard(idx);
    });
  });
}

function refreshPopularCategoryImageOptions(){
  const productOptions = allProducts
    .filter(p => (p.image_url || '').trim())
    .map(p => `<option value="${escapeAttr(p.image_url)}">${escapeHtml(p.name || 'Product')}${p.category ? ' — ' + escapeHtml(p.category) : ''}</option>`)
    .join('');

  [1,2,3,4,5].forEach((idx)=>{
    const select = document.getElementById(`popularCategory${idx}ImageSelect`);
    const imageField = document.getElementById(`popularCategory${idx}Image`);
    if(!select || !imageField) return;
    const current = imageField.value.trim();
    select.innerHTML = '<option value="">Use existing product image...</option>' + productOptions;
    if(current){
      const exists = [...select.options].some(opt => opt.value === current);
      select.value = exists ? current : '';
    } else {
      select.value = '';
    }
  });
}

[1,2,3,4,5].forEach((idx)=>{
  bindPopularCategoryUpload(`popularCategory${idx}Upload`, `popularCategory${idx}Preview`, `popularCategory${idx}Image`);
  bindPopularCategoryImageSelect(`popularCategory${idx}ImageSelect`, `popularCategory${idx}Image`, `popularCategory${idx}Preview`);
});
bindPopularCategoryActionButtons();

document.getElementById('oPhoto').addEventListener('change', async (e)=>{
  const file = e.target.files[0];
  if(!file) return;

  try{
    setOfferUploadStatus('loading', 'Preparing image...');
    const preparedFile = await prepareImage(file);
    editingOfferPhotoFile = preparedFile;
    setOfferUploadStatus('loading', `Selected ${preparedFile.name}`);
    const previewUrl = await createImagePreviewUrl(preparedFile);
    if(!previewUrl) throw new Error('Could not create an image preview.');
    document.getElementById('offerPhotoPreview').innerHTML = `<img src="${previewUrl}" alt="preview">`;
    setOfferUploadStatus('done', 'Image ready for upload.');
  }catch(error){
    e.target.value = '';
    editingOfferPhotoFile = null;
    setOfferUploadStatus(null);
    showToast('err', error.message || 'Could not prepare this image.');
  }
});

function validateProductForm(){
  let ok = true;
  const name = document.getElementById('pName').value.trim();
  const slug = document.getElementById('pSlug').value.trim();
  const brandDisplay = document.getElementById('pBrandDisplay').value.trim();
  const brandKey = document.getElementById('pBrandKey').value.trim();
  const category = document.getElementById('pCategory').value;
  const price = Number(document.getElementById('pPrice').value || 0);

  const slugOk = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);

  setRequiredError('pName', !name);
  setRequiredError('pSlug', !slug || !slugOk, 'Slug must use lowercase letters, numbers, and hyphens only.');
  setRequiredError('pBrandDisplay', !brandDisplay);
  setRequiredError('pBrandKey', !brandKey);
  setRequiredError('pCategory', !category);
  setRequiredError('pPrice', price < 0, 'Price cannot be negative.');

  if(!name || !slugOk || !brandDisplay || !brandKey || !category || price < 0) ok = false;
  if(category === '__other__' && !document.getElementById('pCategoryOther').value.trim()){
    showToast('err','Please type a custom category name.');
    ok = false;
  }

  return ok;
}

function findProductWithSlug(slug, excludeId = ''){
  const normalizedSlug = slug.trim().toLowerCase();
  return allProducts.find(product =>
    String(product.slug || '').trim().toLowerCase() === normalizedSlug &&
    String(product.id) !== String(excludeId)
  );
}

/* ---------- products ---------- */
async function loadProducts(){
  const tbody = document.getElementById('prodTableBody');
  tbody.innerHTML = skeletonRows(6);

  if(!BACKEND_CONFIGURED || !supabaseClient) return;

  const { data, error } = await supabaseClient
    .from('products')
    .select('*')
    .order('created_at', { ascending:false })
    .limit(1000);
  if(error){
    showToast('err', 'Failed to load products: ' + error.message);
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">Could not load products.</div></td></tr>`;
    return;
  }
  allProducts = data || [];
  state.products.page = 1;
  renderProducts();
  renderTopProductPicker();
  renderHomepageDealProductPickers();
  refreshPopularCategoryImageOptions();
  updateAnalytics();
}

function renderTopProductPicker(){
  const picker = document.getElementById('topProductPicker');
  const count = document.getElementById('topProductCount');
  if(!picker || !count) return;

  const addButton = document.getElementById('addTopProductBtn');
  if(addButton) addButton.disabled = !isAllowed('edit_product');

  const selected = allProducts.filter(p=>p.is_top_product).length;
  count.textContent = `${selected} selected`;
  if(!allProducts.length){
    picker.innerHTML = '<p class="muted">Add products first, then choose your top sellers here.</p>';
    return;
  }

  const categories = [...new Set(allProducts.map(p=>p.category || 'Uncategorised'))].sort();
  picker.innerHTML = categories.map(category=>{
    const products = allProducts.filter(p=>(p.category || 'Uncategorised') === category);
    return `<div class="top-product-group">
      <h5>${escapeHtml(category)}</h5>
      ${products.map(p=>`<div class="top-product-option">
        <input type="checkbox" data-top-product="${escapeAttr(p.id)}" aria-label="Show ${escapeAttr(p.name || 'product')} in Top Products" ${p.is_top_product ? 'checked' : ''} ${isAllowed('edit_product') ? '' : 'disabled'}>
        <span class="top-product-option-body">
          <span class="top-product-image-wrap"><img src="${escapeAttr(safeImageUrl(resolveProductImage(p, p.image_url)))}" alt="" data-top-image-preview="${escapeAttr(p.id)}"></span>
          <span>${escapeHtml(p.name || 'Unnamed product')} <small>${escapeHtml(p.brand_display || '')}</small></span>
          <span class="top-product-image-action">
            <input type="file" accept="image/*" data-top-image="${escapeAttr(p.id)}" ${isAllowed('edit_product') ? '' : 'disabled'}>
          </span>
          <span class="top-product-manage-actions">
            ${isAllowed('edit_product') ? `<button type="button" data-top-edit="${escapeAttr(p.id)}" title="Edit product" aria-label="Edit ${escapeAttr(p.name || 'product')}"><i class="fa-solid fa-pen"></i></button>` : ''}
            ${isAllowed('delete_product') ? `<button type="button" data-top-delete="${escapeAttr(p.id)}" title="Delete product" aria-label="Delete ${escapeAttr(p.name || 'product')}"><i class="fa-solid fa-trash"></i></button>` : ''}
          </span>
        </span>
      </div>`).join('')}
    </div>`;
  }).join('');

  picker.querySelectorAll('[data-top-image-preview]').forEach(image=>{
    image.addEventListener('error', ()=>{
      image.onerror = null;
      image.src = IMAGE_FALLBACK_DATA_URL;
    }, { once:true });
  });

  picker.querySelectorAll('[data-top-product]').forEach(input=>{
    input.addEventListener('change', ()=> setTopProduct(input.dataset.topProduct, input.checked, input));
  });
  picker.querySelectorAll('[data-top-image]').forEach(input=>{
    input.addEventListener('change', ()=> uploadTopProductImage(input.dataset.topImage, input));
  });
  picker.querySelectorAll('[data-top-edit]').forEach(button=>{
    button.addEventListener('click', ()=> startEdit(button.dataset.topEdit));
  });
  picker.querySelectorAll('[data-top-delete]').forEach(button=>{
    button.addEventListener('click', ()=> deleteProduct(button.dataset.topDelete));
  });
}

function renderHomepageDealProductPickers(){
  const saveButton = document.getElementById('saveHomepageDealProductsBtn');
  if(saveButton) saveButton.disabled = !isAllowed('edit_product');
  const hotPicksSaveButton = document.getElementById('saveHotPicksBtn');
  if(hotPicksSaveButton) hotPicksSaveButton.disabled = !isAllowed('edit_product');

  ALL_HOME_PAGE_DEAL_SECTIONS.forEach(section=>{
    const picker = document.getElementById(section.pickerId);
    if(!picker) return;
    if(!allProducts.length){
      picker.innerHTML = '<p class="muted">Add or import products first, then select them here.</p>';
      return;
    }

    const selectedIds = new Set(homepageDealProducts[section.key] || []);
    const categories = [...new Set(allProducts.map(product=>product.category || 'Uncategorised'))].sort();
    picker.innerHTML = categories.map(category=>{
      const products = allProducts.filter(product=>(product.category || 'Uncategorised') === category);
      return `<div class="top-product-group">
        <h5>${escapeHtml(category)}</h5>
        ${products.map(product=>{
          const id = String(product.id || '');
          const imageUrl = safeImageUrl(resolveProductImage(product, product.image_url));
          const searchText = `${product.name || ''} ${product.brand_display || ''} ${category}`.toLowerCase();
          return `<label class="top-product-option" data-product-search="${escapeAttr(searchText)}">
            <input type="checkbox" data-homepage-deal-product="${escapeAttr(section.key)}" value="${escapeAttr(id)}" aria-label="Add ${escapeAttr(product.name || 'product')} to ${escapeAttr(section.title)}" ${selectedIds.has(id) ? 'checked' : ''} ${isAllowed('edit_product') ? '' : 'disabled'}>
            <span class="top-product-option-body">
              <span class="top-product-image-wrap${imageUrl ? '' : ' has-image-error'}" ${imageUrl ? '' : 'title="No product image is saved"'}>
                ${imageUrl ? `<img src="${escapeAttr(imageUrl)}" alt="" loading="lazy"><small class="top-product-image-error hidden">Image unavailable</small>` : '<i class="fa-solid fa-image top-product-image-missing" aria-hidden="true"></i><small class="top-product-image-error">No image</small>'}
              </span>
              <span>${escapeHtml(product.name || 'Unnamed product')} <small>${escapeHtml(product.brand_display || '')}</small></span>
            </span>
          </label>`;
        }).join('')}
      </div>`;
    }).join('');

    picker.querySelectorAll('.top-product-image-wrap img').forEach(image=>{
      image.addEventListener('error', ()=>{
        image.onerror = null;
        image.src = IMAGE_FALLBACK_DATA_URL;
        image.alt = 'Product image unavailable';
        const wrapper = image.closest('.top-product-image-wrap');
        wrapper.classList.add('has-image-error');
        wrapper.title = 'Product image failed to load. Edit this product and upload a replacement.';
        wrapper.querySelector('.top-product-image-error')?.classList.remove('hidden');
      }, { once:true });
    });

    const searchInput = document.querySelector(`[data-homepage-deal-search="${section.key}"]`);
    if(searchInput){
      const filterProducts = ()=>{
        const query = searchInput.value.trim().toLowerCase();
        picker.querySelectorAll('[data-product-search]').forEach(product=>{
          product.hidden = !product.dataset.productSearch.includes(query);
        });
        picker.querySelectorAll('.top-product-group').forEach(group=>{
          group.hidden = ![...group.querySelectorAll('[data-product-search]')].some(product=>!product.hidden);
        });
      };
      searchInput.oninput = filterProducts;
      filterProducts();
    }
  });
}

document.getElementById('saveHomepageDealProductsBtn')?.addEventListener('click', async (event)=>{
  const button = event.currentTarget;
  const messageId = 'homepageDealProductsMsg';
  if(!isAllowed('edit_product')){
    setMessage(messageId, 'err', 'Your account does not have permission to edit featured sections.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage(messageId, 'err', 'Backend is not configured.');
    return;
  }

  const selectedProducts = Object.fromEntries(HOMEPAGE_DEAL_SECTIONS.map(section=>[
    section.key,
    [...document.querySelectorAll(`[data-homepage-deal-product="${section.key}"]:checked`)]
      .map(input=>input.value)
  ]));
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();
    if(existing.error) throw existing.error;

    const currentSettings = existing.data?.settings || {};
    const mergedSettings = {
      ...currentSettings,
      homepageDealProducts: selectedProducts
    };
    const { error } = await supabaseClient.from('site_settings').upsert({
      id:'storefront',
      settings:mergedSettings,
      updated_at:new Date().toISOString()
    }, { onConflict:'id' });
    if(error) throw error;

    homepageDealProducts = selectedProducts;
    setMessage(messageId, 'ok', 'Featured sections updated. Refresh the storefront to see your changes.');
    logAdminActionSafe('update_homepage_deal_sections', 'site_settings', 'storefront', selectedProducts);
  }catch(error){
    const message = /row-level security|rls|permission/i.test(error.message || '')
      ? 'Supabase blocked this update. Confirm your account has permission to edit site settings.'
      : `Could not update featured sections: ${error.message || 'Unknown error.'}`;
    setMessage(messageId, 'err', message);
  }finally{
    button.disabled = !isAllowed('edit_product');
    button.innerHTML = '<i class="fa-solid fa-check"></i> Update Featured Deal Sections';
  }
});

document.getElementById('hotPicksForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  const messageId = 'hotPicksMsg';
  if(!isAllowed('edit_product')){
    setMessage(messageId, 'err', 'Your account does not have permission to edit Hardware Hot Picks.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage(messageId, 'err', 'Backend is not configured.');
    return;
  }

  const selectedProducts = [...document.querySelectorAll('[data-homepage-deal-product="hotPicks"]:checked')]
    .map(input=>input.value);
  const button = document.getElementById('saveHotPicksBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();
    if(existing.error) throw existing.error;

    const currentSettings = existing.data?.settings || {};
    const settings = {
      ...currentSettings,
      homepageDealProducts: {
        ...(currentSettings.homepageDealProducts || {}),
        hotPicks: selectedProducts
      }
    };
    const { error } = await supabaseClient.from('site_settings').upsert({
      id:'storefront',
      settings,
      updated_at:new Date().toISOString()
    }, { onConflict:'id' });
    if(error) throw error;

    homepageDealProducts = {
      ...homepageDealProducts,
      hotPicks: selectedProducts
    };
    setMessage(messageId, 'ok', 'Hardware Hot Picks updated. Refresh the storefront to see your changes.');
    logAdminActionSafe('update_hot_picks', 'site_settings', 'storefront', { selectedProducts });
  }catch(error){
    const message = /row-level security|rls|permission/i.test(error.message || '')
      ? 'Supabase blocked this update. Confirm your account has permission to edit site settings.'
      : `Could not update Hardware Hot Picks: ${error.message || 'Unknown error.'}`;
    setMessage(messageId, 'err', message);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Update Hardware Hot Picks';
  }
});

document.getElementById('hotPicksHeadingForm')?.addEventListener('submit', async (event)=>{
  event.preventDefault();
  const messageId = 'hotPicksHeadingMsg';
  if(!isAllowed('edit_product')){
    setMessage(messageId, 'err', 'Your account does not have permission to edit the heading.');
    return;
  }
  if(!supabaseClient || !BACKEND_CONFIGURED){
    setMessage(messageId, 'err', 'Backend is not configured.');
    return;
  }

  const word = document.getElementById('hotPicksWord').value.trim() || 'HARDWARE';
  const button = document.getElementById('saveHotPicksHeadingBtn');
  button.disabled = true;
  button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  try{
    const existing = await supabaseClient
      .from('site_settings')
      .select('settings')
      .eq('id', 'storefront')
      .maybeSingle();
    if(existing.error) throw existing.error;

    const currentSettings = existing.data?.settings || {};
    const settings = {
      ...currentSettings,
      hotPicks: {
        ...(currentSettings.hotPicks || {}),
        word
      }
    };
    const { error } = await supabaseClient.from('site_settings').upsert({
      id:'storefront',
      settings,
      updated_at:new Date().toISOString()
    }, { onConflict:'id' });
    if(error) throw error;

    setMessage(messageId, 'ok', 'Heading updated. Refresh the storefront to see the change.');
    logAdminActionSafe('update_hot_picks_heading', 'site_settings', 'storefront', { word });
  }catch(error){
    const message = /row-level security|rls|permission/i.test(error.message || '')
      ? 'Supabase blocked this update. Confirm your account has permission to edit site settings.'
      : `Could not update the heading: ${error.message || 'Unknown error.'}`;
    setMessage(messageId, 'err', message);
  }finally{
    button.disabled = false;
    button.innerHTML = '<i class="fa-solid fa-check"></i> Update Heading';
  }
});

async function uploadTopProductImage(id, input){
  const file = input.files?.[0];
  if(!file) return;
  if(!BACKEND_CONFIGURED || !supabaseClient || !isAllowed('edit_product')){
    input.value = '';
    showToast('err', 'You need an active admin connection and edit permission to upload this image.');
    return;
  }

  input.disabled = true;
  try{
    const preparedFile = await prepareImage(file);
    const { publicUrl: imageUrl } = await uploadImageToStorage(preparedFile, ['product-photos', 'product-photo']);

    const { error } = await supabaseClient.from('products').update({image_url: imageUrl}).eq('id', id);
    if(error) throw error;
    const product = allProducts.find(p=>p.id===id);
    if(product) product.image_url = imageUrl;
    const preview = document.querySelector(`[data-top-image-preview="${CSS.escape(id)}"]`);
    if(preview){ preview.src = imageUrl; preview.style.display = 'block'; }
    showToast('ok','Top product image updated.');
  }catch(err){
    showToast('err', err.message || 'Could not update product image.');
  }finally{
    input.disabled = false;
    input.value = '';
  }
}

async function setTopProduct(id, isTopProduct, input){
  if(!isAllowed('edit_product') || !BACKEND_CONFIGURED || !supabaseClient) return;
  input.disabled = true;
  const product = allProducts.find(p=>p.id===id);
  const previous = product?.is_top_product;
  if(product) product.is_top_product = isTopProduct;
  document.getElementById('topProductCount').textContent = `${allProducts.filter(p=>p.is_top_product).length} selected`;

  const { error } = await supabaseClient.from('products').update({is_top_product: isTopProduct}).eq('id', id);
  if(error){
    if(product) product.is_top_product = previous;
    input.checked = Boolean(previous);
    showToast('err', 'Could not update top-selling selection. Run top_products_migration.sql first.');
  }else{
    showToast('ok', isTopProduct ? 'Added to Top Products.' : 'Removed from Top Products.');
  }
  input.disabled = false;
}

function getFilteredProducts(){
  const s = state.products;
  let list = [...allProducts];
  const q = s.search.toLowerCase();
  if(q){
    list = list.filter(p =>
      (p.name || '').toLowerCase().includes(q) ||
      (p.brand_display || '').toLowerCase().includes(q) ||
      (p.category || '').toLowerCase().includes(q)
    );
  }
  if(s.availability){
    list = list.filter(p => p.availability === s.availability);
  }

  if(s.colSort.col){
    const dir = s.colSort.dir;
    list.sort((a,b)=>{
      if(s.colSort.col === 'name') return (a.name||'').localeCompare(b.name||'') * dir;
      if(s.colSort.col === 'price') return (parsePrice(a.price)-parsePrice(b.price)) * dir;
      return 0;
    });
    return list;
  }

  switch(s.sort){
    case 'name_asc': list.sort((a,b)=>(a.name||'').localeCompare(b.name||'')); break;
    case 'price_desc': list.sort((a,b)=>parsePrice(b.price)-parsePrice(a.price)); break;
    case 'price_asc': list.sort((a,b)=>parsePrice(a.price)-parsePrice(b.price)); break;
    default: break;
  }
  return list;
}

function renderProducts(){
  const list = getFilteredProducts();
  const tbody = document.getElementById('prodTableBody');
  const s = state.products;
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / s.pageSize));
  if(s.page > pages) s.page = pages;
  const start = (s.page - 1) * s.pageSize;
  const pageList = list.slice(start, start + s.pageSize);

  document.getElementById('prodCount').textContent = `${total} product${total===1?'':'s'}`;
  document.getElementById('prodPageInfo').textContent = `Page ${s.page} of ${pages}`;
  document.getElementById('prodPrevBtn').disabled = s.page <= 1;
  document.getElementById('prodNextBtn').disabled = s.page >= pages;

  if(!pageList.length){
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i class="fa-solid fa-box-open"></i>No products found.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = pageList.map(p=>{
    const imageUrl = safeImageUrl(resolveProductImage(p, p.image_url));
    const safeName = escapeHtml(p.name || '');
    const safeBrand = escapeHtml(p.brand_display || '');
    const safeCategory = escapeHtml(p.category || '');
    const safeId = escapeAttr(p.id || '');
    const priceNum = parsePrice(p.price);
    return `
    <tr>
      <td><img class="row-thumb" src="${escapeAttr(imageUrl)}" alt="${escapeAttr(p.name || '')}" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'"></td>
      <td><b>${safeName}</b><br><span class="muted" style="font-size:.74rem;">${safeBrand}</span></td>
      <td>${safeCategory}</td>
      <td>${priceNum > 0 ? 'KES ' + priceNum.toLocaleString() : '<span class="muted">Ask price</span>'}</td>
      <td>${statusBadge(p.availability)}</td>
      <td class="row-actions">
        ${isAllowed('edit_product') ? `<button data-edit="${safeId}" title="Edit"><i class="fa-solid fa-pen"></i></button>` : ''}
        ${isAllowed('delete_product') ? `<button data-delete="${safeId}" title="Delete"><i class="fa-solid fa-trash"></i></button>` : ''}
      </td>
    </tr>
  `;
  }).join('');

  tbody.querySelectorAll('[data-edit]').forEach(b=> b.addEventListener('click', ()=> startEdit(b.dataset.edit)));
  tbody.querySelectorAll('[data-delete]').forEach(b=> b.addEventListener('click', ()=> deleteProduct(b.dataset.delete)));
}

function startEdit(id){
  const p = allProducts.find(x=>x.id===id);
  if(!p) return;
  document.getElementById('formTitle').textContent = 'Edit Product';
  document.getElementById('pId').value = p.id;
  document.getElementById('pName').value = p.name || '';
  document.getElementById('pSlug').value = p.slug || '';
  document.getElementById('pSlug').dataset.touched = '1';
  document.getElementById('pBrandDisplay').value = p.brand_display || '';
  document.getElementById('pBrandKey').value = p.brand_key || '';
  document.getElementById('pModelType').value = p.model_type || '';
  document.getElementById('pPrice').value = p.price || 0;
  document.getElementById('pAvailability').value = p.availability || 'In Stock';
  document.getElementById('pColors').value = p.colors || '';
  document.getElementById('pSizes').value = p.sizes || '';
  document.getElementById('pSizePrices').value = p.size_prices || '';
  document.getElementById('pDescription').value = p.description || '';
  document.getElementById('pTopProduct').checked = Boolean(p.is_top_product);

  const catSelect = document.getElementById('pCategory');
  const known = [...catSelect.options].map(o=>o.value);
  if(known.includes(p.category)){
    catSelect.value = p.category;
    document.getElementById('pCategoryOther').classList.add('hidden');
  }else{
    catSelect.value = '__other__';
    document.getElementById('pCategoryOther').classList.remove('hidden');
    document.getElementById('pCategoryOther').value = p.category || '';
  }

  const safeProductPreviewUrl = safeImageUrl(resolveProductImage(p, p.image_url));
  document.getElementById('photoPreview').innerHTML = safeProductPreviewUrl ? `<img src="${escapeAttr(safeProductPreviewUrl)}" alt="current">` : '<i class="fa-solid fa-image"></i>';
  editingPhotoFile = null;
  setUploadStatus(null);
  document.getElementById('cancelEditBtn').classList.remove('hidden');
  window.scrollTo({top:0, behavior:'smooth'});
}

function startAddTopProduct(){
  if(!isAllowed('edit_product')){
    showToast('err', 'You do not have permission to add products.');
    return;
  }
  resetForm();
  document.getElementById('pTopProduct').checked = true;
  document.getElementById('formTitle').textContent = 'Add Top Product';
  document.getElementById('productForm').scrollIntoView({ behavior:'smooth', block:'start' });
  document.getElementById('pName').focus({ preventScroll:true });
}

function resetForm(){
  document.getElementById('productForm').reset();
  document.getElementById('pId').value = '';
  document.getElementById('pSlug').dataset.touched = '';
  document.getElementById('formTitle').textContent = 'Add Product';
  document.getElementById('photoPreview').innerHTML = '<i class="fa-solid fa-image"></i>';
  document.getElementById('pCategoryOther').classList.add('hidden');
  document.getElementById('pColors').value = '';
  document.getElementById('pSizes').value = '';
  document.getElementById('pSizePrices').value = '';
  document.getElementById('cancelEditBtn').classList.add('hidden');
  document.getElementById('pPhoto').value = '';
  editingPhotoFile = null;
  setUploadStatus(null);
  clearMessage('formMsg');
}

document.getElementById('cancelEditBtn').addEventListener('click', resetForm);
document.getElementById('addTopProductBtn').addEventListener('click', startAddTopProduct);

async function deleteProduct(id){
  if(!isAllowed('delete_product')) return;
  const ok = await confirmAction('Delete product','This action cannot be undone. Delete this product?');
  if(!ok) return;

  const { error } = await supabaseClient.from('products').delete().eq('id', id);
  if(error){ showToast('err', 'Could not delete: ' + error.message); return; }
  showToast('ok', 'Product deleted.');
  logAdminActionSafe('delete_product', 'products', id, { source: 'admin_ui' });
  loadProducts();
}

document.getElementById('productForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  clearMessage('formMsg');
  if(!validateProductForm()) return;

  if(!isAllowed('edit_product')){
    showToast('err','You do not have permission to save products.');
    return;
  }

  if(!BACKEND_CONFIGURED){
    setMessage('formMsg','err','Backend not configured yet.');
    return;
  }

  const productId = document.getElementById('pId').value;
  const slug = document.getElementById('pSlug').value.trim();
  if(findProductWithSlug(slug, productId)){
    const message = `The slug "${slug}" is already used by another product. Choose a unique slug or edit the existing product.`;
    setRequiredError('pSlug', true, message);
    setMessage('formMsg', 'err', message);
    return;
  }

  const saveBtn = document.getElementById('saveBtn');
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
  let saveStage = 'product database write';

  try{
    const id = productId;
    const category = document.getElementById('pCategory').value === '__other__'
      ? document.getElementById('pCategoryOther').value.trim()
      : document.getElementById('pCategory').value;

    let imageUrl = null;
    const existing = id ? allProducts.find(p=>p.id===id) : null;
    if(existing) imageUrl = existing.image_url;

    if(editingPhotoFile){
      saveStage = 'photo upload';
      setUploadStatus('loading', 'Optimizing and uploading image...');
      const uploadedImage = await uploadImageToStorage(editingPhotoFile, ['product-photos', 'product-photo']);
      imageUrl = uploadedImage.publicUrl;
      setUploadStatus('done', 'Image uploaded successfully.');
    }
    saveStage = 'product database write';

    const payload = {
      name: document.getElementById('pName').value.trim(),
      slug: document.getElementById('pSlug').value.trim(),
      brand_display: document.getElementById('pBrandDisplay').value.trim(),
      brand_key: document.getElementById('pBrandKey').value.trim().toLowerCase(),
      model_type: document.getElementById('pModelType').value.trim(),
      category,
      price: Number(document.getElementById('pPrice').value) || 0,
      availability: document.getElementById('pAvailability').value,
      colors: document.getElementById('pColors').value.trim(),
      sizes: document.getElementById('pSizes').value.trim(),
      size_prices: document.getElementById('pSizePrices').value.trim(),
      description: document.getElementById('pDescription').value.trim(),
      image_url: imageUrl || '',
      is_top_product: document.getElementById('pTopProduct').checked
    };

    if(id){
      const { error } = await supabaseClient.from('products').update(payload).eq('id', id);
      if(error) throw error;
      showToast('ok','Product updated.');
      logAdminActionSafe('update_product', 'products', id, {
        source: 'admin_ui',
        slug: payload.slug,
        name: payload.name,
        availability: payload.availability
      });
    }else{
      const { data, error } = await supabaseClient.from('products').insert(payload).select('id').single();
      if(error) throw error;
      showToast('ok','Product created.');
      logAdminActionSafe('create_product', 'products', data?.id || null, {
        source: 'admin_ui',
        slug: payload.slug,
        name: payload.name,
        availability: payload.availability
      });
    }

    setMessage('formMsg','ok','Saved successfully.');
    resetForm();
    loadProducts();
  }catch(err){
    const raw = err?.message || 'Something went wrong.';
    let friendly = raw;

    const duplicateSlug = err?.code === '23505' &&
      /products_slug_key|slug/i.test(`${err?.constraint || ''} ${raw} ${err?.details || ''}`);
    if(duplicateSlug){
      const message = `The slug "${slug}" is already used by another product. Choose a unique slug or edit the existing product.`;
      setRequiredError('pSlug', true, message);
      friendly = message;
    }else if(/row-level security|permission|not allowed|violates/i.test(raw)){
      const diagnostic = [
        `Signed-in role: ${currentUserRole || 'unassigned'}.`,
        `Supabase error: ${raw}`,
        err?.code ? `Code: ${err.code}.` : '',
        err?.hint ? `Hint: ${err.hint}` : ''
      ].filter(Boolean).join(' ');
      friendly = `${getProductPermissionGuidance(saveStage)} ${diagnostic}`;
    }else if(saveStage === 'photo upload'){
      friendly = `${raw} Check that the product-photos bucket exists and its Storage upload policy is installed.`;
    }

    setMessage('formMsg','err', friendly);
    showToast('err', friendly);
    setUploadStatus(null);
  }finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Save Product';
  }
});

/* ---------- offers ---------- */
function normalizeOfferPriceText(offer){
  const val = (offer?.price_text || '').toString().trim();
  if(!val) return '';
  return val;
}

let offersTableMissingNotified = false;

function isOffersTableMissingError(error){
  const msg = String(error?.message || '').toLowerCase();
  const details = String(error?.details || '').toLowerCase();
  const hint = String(error?.hint || '').toLowerCase();
  return (
    msg.includes("could not find the table 'public.offers'") ||
    msg.includes('relation "offers" does not exist') ||
    details.includes("could not find the table 'public.offers'") ||
    hint.includes('schema cache')
  );
}

async function loadOffers(){
  const tbody = document.getElementById('offersTableBody');
  tbody.innerHTML = skeletonRows(6);

  if(!BACKEND_CONFIGURED || !supabaseClient) return;

  const { data, error } = await supabaseClient
    .from('offers')
    .select('*')
    .order('sort_order', { ascending:true })
    .order('created_at', { ascending:false })
    .limit(1000);

  if(error){
    if(isOffersTableMissingError(error)){
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">Offers table is missing. Run <b>admin2/create_offers_table.sql</b> in Supabase SQL Editor, then refresh this page.</div></td></tr>`;
      if(!offersTableMissingNotified){
        showToast('err', 'Offers table missing. Run admin2/create_offers_table.sql in Supabase SQL Editor.');
        offersTableMissingNotified = true;
      }
      return;
    }

    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state">Could not load offers. Ensure the <b>offers</b> table exists and is readable.</div></td></tr>`;
    showToast('err', 'Failed to load offers: ' + error.message);
    return;
  }

  allOffers = data || [];
  state.offers.page = 1;
  renderOffers();
}

function getFilteredOffers(){
  const s = state.offers;
  let list = [...allOffers];
  const q = s.search.toLowerCase();

  if(q){
    list = list.filter(o =>
      (o.title || '').toLowerCase().includes(q) ||
      normalizeOfferPriceText(o).toLowerCase().includes(q)
    );
  }

  if(s.active === 'active') list = list.filter(o => !!o.is_active);
  if(s.active === 'inactive') list = list.filter(o => !o.is_active);

  switch(s.sort){
    case 'title_asc':
      list.sort((a,b)=>(a.title || '').localeCompare(b.title || ''));
      break;
    case 'created_desc':
      list.sort((a,b)=>new Date(b.created_at || 0) - new Date(a.created_at || 0));
      break;
    default:
      list.sort((a,b)=>{
        const sa = Number(a.sort_order || 0);
        const sb = Number(b.sort_order || 0);
        if(sa !== sb) return sa - sb;
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      });
      break;
  }

  return list;
}

function renderOffers(){
  const list = getFilteredOffers();
  const tbody = document.getElementById('offersTableBody');
  const total = list.length;

  document.getElementById('offersCount').textContent = `${total} advertisement${total===1?'':'s'}`;
  document.getElementById('offersBadge').textContent = total;

  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i class="fa-solid fa-tag"></i>No offers found.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(o=>{
    const priceText = normalizeOfferPriceText(o);
    const safeTitle = escapeHtml(o.title || '');
    const safeOfferId = escapeAttr(o.id || '');
    const safeImage = safeImageUrl(o.image_url);
    return `
      <tr>
        <td><img class="row-thumb" src="${escapeAttr(safeImage)}" alt="${escapeAttr(o.title || '')}" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'"></td>
        <td><b>${safeTitle}</b></td>
        <td>${priceText ? `KES ${escapeHtml(priceText)} +VAT` : '<span class="muted">Ask price</span>'}</td>
        <td>${o.is_active ? '<span class="badge badge-ok">Active</span>' : '<span class="badge badge-warn">Inactive</span>'}</td>
        <td>${Number(o.sort_order || 0)}</td>
        <td class="row-actions">
          ${isAllowed('edit_offer') ? `<button data-offer-edit="${safeOfferId}" title="Edit"><i class="fa-solid fa-pen"></i></button>` : ''}
          ${isAllowed('delete_offer') ? `<button data-offer-delete="${safeOfferId}" title="Delete"><i class="fa-solid fa-trash"></i></button>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('[data-offer-edit]').forEach(b=> b.addEventListener('click', ()=> startOfferEdit(b.dataset.offerEdit)));
  tbody.querySelectorAll('[data-offer-delete]').forEach(b=> b.addEventListener('click', ()=> deleteOffer(b.dataset.offerDelete)));
}

function startOfferEdit(id){
  const offer = allOffers.find(x=>x.id===id);
  if(!offer) return;

  document.getElementById('offerFormTitle').textContent = 'Edit Advertisement';
  document.getElementById('oId').value = offer.id;
  document.getElementById('oTitle').value = offer.title || '';
  document.getElementById('oPriceText').value = normalizeOfferPriceText(offer);
  document.getElementById('oPriceNumber').value = '';
  document.getElementById('oWhatsappText').value = offer.whatsapp_text || '';
  document.getElementById('oSortOrder').value = Number(offer.sort_order || 0);
  document.getElementById('oIsActive').checked = !!offer.is_active;
  const safeOfferPreviewUrl = safeImageUrl(offer.image_url);
  document.getElementById('offerPhotoPreview').innerHTML = safeOfferPreviewUrl ? `<img src="${escapeAttr(safeOfferPreviewUrl)}" alt="current">` : '<i class="fa-solid fa-image"></i>';
  document.getElementById('cancelOfferEditBtn').classList.remove('hidden');
  document.getElementById('deleteOfferBtn').classList.toggle('hidden', !isAllowed('delete_offer'));
  editingOfferPhotoFile = null;
  document.getElementById('oPhoto').value = '';
  setOfferUploadStatus(null);
  clearMessage('offerFormMsg');
  switchTab('offers');
  window.scrollTo({ top:0, behavior:'smooth' });
}

function resetOfferForm(){
  document.getElementById('offerForm').reset();
  document.getElementById('oId').value = '';
  document.getElementById('offerFormTitle').textContent = 'Create Advertisement';
  document.getElementById('offerPhotoPreview').innerHTML = '<i class="fa-solid fa-image"></i>';
  document.getElementById('cancelOfferEditBtn').classList.add('hidden');
  document.getElementById('deleteOfferBtn').classList.add('hidden');
  document.getElementById('oPhoto').value = '';
  document.getElementById('oSortOrder').value = '0';
  document.getElementById('oIsActive').checked = true;
  editingOfferPhotoFile = null;
  setOfferUploadStatus(null);
  clearMessage('offerFormMsg');
  setRequiredError('oTitle', false);
}

document.getElementById('cancelOfferEditBtn').addEventListener('click', resetOfferForm);
document.getElementById('deleteOfferBtn').addEventListener('click', async ()=>{
  const id = document.getElementById('oId').value;
  if(!id) return;
  await deleteOffer(id);
});

async function deleteOffer(id){
  if(!isAllowed('delete_offer')) return;
  const ok = await confirmAction('Delete advertisement', 'This action cannot be undone. Delete this advertisement?');
  if(!ok) return;

  const { error } = await supabaseClient.from('offers').delete().eq('id', id);
  if(error){
    showToast('err', 'Could not delete offer: ' + error.message);
    return;
  }
  showToast('ok', 'Advertisement deleted.');
  logAdminActionSafe('delete_offer', 'offers', id, { source: 'admin_ui' });
  loadOffers();
}

document.getElementById('offerForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  clearMessage('offerFormMsg');

  const title = document.getElementById('oTitle').value.trim();
  setRequiredError('oTitle', !title);
  if(!title) return;

  if(!isAllowed('edit_offer')){
    showToast('err', 'You do not have permission to save advertisements.');
    return;
  }

  const saveBtn = document.getElementById('saveOfferBtn');
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';

  try{
    const id = document.getElementById('oId').value;
    const current = id ? allOffers.find(o=>o.id===id) : null;
    let imageUrl = current?.image_url || '';

    if(editingOfferPhotoFile){
      setOfferUploadStatus('loading', 'Optimizing and uploading image...');
      const uploadedImage = await uploadImageToStorage(editingOfferPhotoFile, ['offer-photos', 'offers', 'product-photos', 'product-photo'], 'offers');
      imageUrl = uploadedImage.publicUrl;
      setOfferUploadStatus('done', 'Image uploaded successfully.');
    }

    const directPriceText = document.getElementById('oPriceText').value.trim();
    const numericPrice = Number(document.getElementById('oPriceNumber').value || 0);
    const normalizedPriceText = directPriceText || (numericPrice > 0 ? String(numericPrice) : '');

    const payload = {
      title,
      price_text: normalizedPriceText,
      image_url: imageUrl,
      whatsapp_text: document.getElementById('oWhatsappText').value.trim(),
      sort_order: Number(document.getElementById('oSortOrder').value || 0),
      is_active: document.getElementById('oIsActive').checked
    };

    if(id){
      const { error } = await supabaseClient.from('offers').update(payload).eq('id', id);
      if(error) throw error;
      showToast('ok', 'Advertisement updated.');
      logAdminActionSafe('update_offer', 'offers', id, {
        source: 'admin_ui',
        title: payload.title,
        is_active: payload.is_active,
        sort_order: payload.sort_order
      });
    }else{
      const { data, error } = await supabaseClient.from('offers').insert(payload).select('id').single();
      if(error) throw error;
      showToast('ok', 'Advertisement created.');
      logAdminActionSafe('create_offer', 'offers', data?.id || null, {
        source: 'admin_ui',
        title: payload.title,
        is_active: payload.is_active,
        sort_order: payload.sort_order
      });
    }

    setMessage('offerFormMsg', 'ok', 'Saved successfully.');
    resetOfferForm();
    loadOffers();
  }catch(err){
    const raw = err?.message || 'Something went wrong while saving advertisement.';
    let friendly = normalizeImageDecodeMessage(raw);
    if(/relation|table|offers/i.test(raw)){
      friendly = 'Offers table is missing or not accessible. Create a Supabase table named "offers" and allow read/write for your role.';
    }else if(/row-level security|permission|not allowed|violates/i.test(raw)){
      friendly = 'Permission blocked by Supabase policy. Allow this signed-in role to insert/update offers and upload offer images.';
    }else if(/bucket|storage|upload/i.test(raw)){
      friendly = 'Offer image upload failed. Create a public Storage bucket like "offer-photos" and permit uploads.';
    }
    setMessage('offerFormMsg', 'err', friendly);
    showToast('err', friendly);
    setOfferUploadStatus(null);
  }finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = '<i class="fa-solid fa-check"></i> Save Advertisement';
  }
});

/* ---------- leads ---------- */
async function loadLeads(){
  const tbody = document.getElementById('leadsTableBody');
  tbody.innerHTML = skeletonRows(7);

  if(!BACKEND_CONFIGURED || !supabaseClient) return;

  const { data, error } = await supabaseClient.from('leads').select('*').order('created_at', { ascending:false });
  if(error){
    showToast('err', 'Failed to load enquiries: ' + error.message);
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state">Could not load enquiries.</div></td></tr>`;
    return;
  }

  allLeads = data || [];
  state.leads.page = 1;
  renderLeads();
  updateAnalytics();
}

function getFilteredLeads(){
  const s = state.leads;
  let list = [...allLeads];
  const q = s.search.toLowerCase();
  if(q){
    list = list.filter(l =>
      (l.name || '').toLowerCase().includes(q) ||
      (l.email || '').toLowerCase().includes(q) ||
      (l.phone || '').toLowerCase().includes(q) ||
      (l.message || '').toLowerCase().includes(q)
    );
  }

  if(s.source){
    list = list.filter(l => (l.source === 'newsletter' ? 'Newsletter' : 'Contact Form') === s.source);
  }

  switch(s.sort){
    case 'date_asc': list.sort((a,b)=> new Date(a.created_at) - new Date(b.created_at)); break;
    case 'name_asc': list.sort((a,b)=> (a.name || '').localeCompare(b.name || '')); break;
    default: list.sort((a,b)=> new Date(b.created_at) - new Date(a.created_at));
  }

  return list;
}

function renderLeads(){
  const list = getFilteredLeads();
  const tbody = document.getElementById('leadsTableBody');
  const s = state.leads;
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / s.pageSize));
  if(s.page > pages) s.page = pages;
  const start = (s.page - 1) * s.pageSize;
  const pageList = list.slice(start, start + s.pageSize);

  document.getElementById('leadsBadge').textContent = total;
  document.getElementById('leadsPageInfo').textContent = `Page ${s.page} of ${pages}`;
  document.getElementById('leadsPrevBtn').disabled = s.page <= 1;
  document.getElementById('leadsNextBtn').disabled = s.page >= pages;

  if(!pageList.length){
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><i class="fa-solid fa-inbox"></i>No enquiries found.</div></td></tr>`;
    return;
  }

  tbody.innerHTML = pageList.map(l=>{
    const safeLeadId = escapeAttr(l.id || '');
    return `
    <tr>
      <td>${escapeHtml(new Date(l.created_at).toLocaleString())}</td>
      <td>${l.source === 'newsletter' ? '<span class="badge badge-soon">Newsletter</span>' : '<span class="badge badge-ok">Contact Form</span>'}</td>
      <td>${escapeHtml(l.name || '�')}</td>
      <td>${escapeHtml(l.phone || '�')}</td>
      <td>${escapeHtml(l.email || '�')}</td>
      <td style="max-width:280px; white-space:normal;">${escapeHtml(l.message || '�')}</td>
      <td class="row-actions">
        ${isAllowed('delete_lead') ? `<button data-lead-delete="${safeLeadId}" title="Delete"><i class="fa-solid fa-trash"></i></button>` : ''}
      </td>
    </tr>
  `;
  }).join('');

  tbody.querySelectorAll('[data-lead-delete]').forEach(btn=> btn.addEventListener('click', async ()=>{
    const ok = await confirmAction('Delete enquiry','Delete this enquiry?');
    if(!ok) return;
    await supabaseClient.from('leads').delete().eq('id', btn.dataset.leadDelete);
    showToast('ok','Enquiry deleted.');
    logAdminActionSafe('delete_lead', 'leads', btn.dataset.leadDelete, { source: 'admin_ui' });
    loadLeads();
  }));

  window._leadsCache = list;
}

async function deleteLeadIds(ids){
  const batchSize = 100;
  for(let i = 0; i < ids.length; i += batchSize){
    const chunk = ids.slice(i, i + batchSize);
    const { error } = await supabaseClient.from('leads').delete().in('id', chunk);
    if(error) throw error;
  }
}

async function deleteFilteredLeads(){
  if(!isAllowed('delete_lead')){
    showToast('err', 'You do not have permission to delete enquiries.');
    return;
  }

  const list = getFilteredLeads();
  if(!list.length){
    showToast('err', 'No enquiries to delete for current filters.');
    return;
  }

  const total = list.length;
  const label = total === 1 ? 'enquiry' : 'enquiries';
  const ok = await confirmAction(
    'Delete enquiries',
    `Delete ${total} ${label} from current results? This action cannot be undone.`
  );
  if(!ok) return;

  try{
    const ids = list.map(l => l.id);
    await deleteLeadIds(ids);
    showToast('ok', `${total} ${label} deleted.`);
    logAdminActionSafe('bulk_delete_leads', 'leads', null, {
      source: 'admin_ui',
      deleted_count: total,
      ids
    });
    loadLeads();
  }catch(error){
    showToast('err', 'Could not delete enquiries: ' + error.message);
  }
}

/* ---------- table controls ---------- */
document.getElementById('prodSearch').addEventListener('input', (e)=>{ state.products.search = e.target.value; state.products.page = 1; renderProducts(); });
document.getElementById('prodFilterAvailability').addEventListener('change', (e)=>{ state.products.availability = e.target.value; state.products.page = 1; renderProducts(); });
document.getElementById('prodSort').addEventListener('change', (e)=>{ state.products.sort = e.target.value; state.products.colSort = {col:'',dir:1}; state.products.page = 1; renderProducts(); });
document.getElementById('prodPrevBtn').addEventListener('click', ()=>{ state.products.page--; renderProducts(); });
document.getElementById('prodNextBtn').addEventListener('click', ()=>{ state.products.page++; renderProducts(); });

document.getElementById('offersSearch').addEventListener('input', (e)=>{ state.offers.search = e.target.value; renderOffers(); });
document.getElementById('offersFilterActive').addEventListener('change', (e)=>{ state.offers.active = e.target.value; renderOffers(); });
document.getElementById('offersSort').addEventListener('change', (e)=>{ state.offers.sort = e.target.value; renderOffers(); });

document.querySelectorAll('#prodTable thead .sortable').forEach(th=> th.addEventListener('click', ()=>{
  const col = th.dataset.col;
  if(state.products.colSort.col === col){
    state.products.colSort.dir *= -1;
  }else{
    state.products.colSort = {col, dir:1};
  }
  renderProducts();
}));

document.getElementById('leadsSearch').addEventListener('input', (e)=>{ state.leads.search = e.target.value; state.leads.page = 1; renderLeads(); });
document.getElementById('leadsFilterSource').addEventListener('change', (e)=>{ state.leads.source = e.target.value; state.leads.page = 1; renderLeads(); });
document.getElementById('leadsSort').addEventListener('change', (e)=>{ state.leads.sort = e.target.value; state.leads.page = 1; renderLeads(); });
document.getElementById('leadsPrevBtn').addEventListener('click', ()=>{ state.leads.page--; renderLeads(); });
document.getElementById('leadsNextBtn').addEventListener('click', ()=>{ state.leads.page++; renderLeads(); });

document.getElementById('refreshLeadsBtn').addEventListener('click', loadLeads);
document.getElementById('importIndexBtn').addEventListener('click', importProductsFromIndex);
document.getElementById('exportLeadsBtn').addEventListener('click', ()=>{
  const list = window._leadsCache || [];
  if(!list.length){ showToast('err','No enquiries to export yet.'); return; }
  const rows = [['Date','Source','Name','Phone','Email','Message'], ...list.map(l=>[
    new Date(l.created_at).toLocaleString(), l.source, l.name||'', l.phone||'', l.email||'', (l.message||'').replace(/\n/g,' ')
  ])];
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], {type:'text/csv'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `frontline-enquiries-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  showToast('ok','CSV exported.');
});
document.getElementById('deleteFilteredLeadsBtn').addEventListener('click', deleteFilteredLeads);

async function initAdminApp(){
  await loadRuntimeConfig();
  initSupabaseClient();
  registerAuthStateListener();
  checkSession();
}

initImageUploadQualityControl();
initAdminApp();