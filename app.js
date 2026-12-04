'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const initial = JSON.parse($('#memory-data').textContent);
const defaults = structuredClone(initial);
let data = structuredClone(initial);
let db;
let expanded = false;
let viewerIndex = 0;
let storyIndex = 0;
let audioCtx = null;
let soundTimer = null;
let localNotes = [];
let localOwnerId = localStorage.getItem('celebrating-kaustiki-local-owner-id');
if (!localOwnerId) {
  localOwnerId = crypto.randomUUID();
  localStorage.setItem('celebrating-kaustiki-local-owner-id', localOwnerId);
}
const notesMigrationKey = 'celebrating-kaustiki-notes-migration-v1';
const modal = $('#modal');
const body = $('#modal-body');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let activeEnvelope = null;
let envelopeOpenTimer = null;
let envelopeState = 'closed';
let pendingLetter = null;
let closingEnvelope = false;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const newId = () => crypto.randomUUID();
const byId = id => data.photos.find(item => item.id === id);
function repairDharaniUnicode(value) {
  return String(value).replace(/I[?\uFFFD]m/g,'I’m').replace(/you[?\uFFFD]re/g,'you’re').replace(/We[?\uFFFD]ll/g,'We’ll');
}
if (defaults.letters.some(letter => letter.id === 'dharani')) {
  defaults.letters = defaults.letters.map(letter => letter.id === 'dharani' ? {...letter,text:repairDharaniUnicode(letter.text)} : letter);
  data.letters = data.letters.map(letter => letter.id === 'dharani' ? {...letter,text:repairDharaniUnicode(letter.text)} : letter);
}

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('show');
  setTimeout(() => $('#toast').classList.remove('show'), 3500);
}
function pauseVideos() { body.querySelectorAll('video').forEach(video => video.pause()); }
function open(content) {
  pauseVideos();
  const letterModal = Boolean(activeEnvelope);
  body.innerHTML = content;
  if (!modal.open) {
    modal.showModal();
    if (letterModal) modal.classList.add('letter-entering');
  }
}
function resetActiveEnvelope() {
  clearTimeout(envelopeOpenTimer);
  envelopeOpenTimer = null;
  pendingLetter = null;
  modal.classList.remove('letter-entering','letter-closing');
  if (!activeEnvelope) { envelopeState = 'closed'; return; }
  activeEnvelope.classList.remove('opening','is-opening','is-open','is-active','is-closing','open');
  activeEnvelope.removeAttribute('style');
  activeEnvelope.querySelectorAll('.envelope-flap,.letter-card').forEach(part => part.removeAttribute('style'));
  activeEnvelope = null;
  envelopeState = 'closed';
}
function closeLetter() {
  if (!activeEnvelope || closingEnvelope) { if (modal.open) { pauseVideos(); modal.close(); } return; }
  closingEnvelope = true;
  clearTimeout(envelopeOpenTimer);
  envelopeOpenTimer = null;
  envelopeState = 'closing';
  if (reduced) {
    modal.classList.remove('letter-entering');
    modal.classList.add('letter-closing');
    setTimeout(() => { closingEnvelope = false; if (modal.open) modal.close(); }, 0);
    return;
  }
  modal.classList.remove('letter-entering');
  modal.classList.add('letter-closing');
  activeEnvelope.classList.remove('is-open');
  activeEnvelope.classList.add('is-closing');
  setTimeout(() => {
    closingEnvelope = false;
    if (modal.open) modal.close();
  }, 700);
}
function close() {
  if (activeEnvelope && modal.open) { closeLetter(); return; }
  pauseVideos();
  if (modal.open) modal.close();
  else resetActiveEnvelope();
}
$('.close').onclick = close;
modal.addEventListener('close', () => {
  pauseVideos();
  resetActiveEnvelope();
  closingEnvelope = false;
});
modal.addEventListener('cancel', event => {
  if (!activeEnvelope) return;
  event.preventDefault();
  closeLetter();
});
modal.addEventListener('click', event => {
  if (event.target === modal) close();
});
document.addEventListener('keydown', event => {
  if (!modal.open || !body.querySelector('.viewer')) return;
  if (event.key === 'ArrowRight') { event.preventDefault(); moveViewer(1); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); moveViewer(-1); }
});

function mediaMarkup(item, thumbnail = false) {
  const src = esc(item.src);
  const focal = item.focal ? ' style="object-position:' + esc(item.focal) + '"' : '';
  if (item.type === 'video') {
    return '<span class="media-shell"><video src="' + src + '" preload="metadata" playsinline ' + (thumbnail ? 'muted' : 'controls autoplay') + '></video>' + (thumbnail ? '<span class="play-badge" aria-hidden="true">▶</span>' : '') + '</span>';
  }
  return '<img src="' + src + '" alt="' + esc(item.alt || item.caption) + '"' + focal + ' loading="' + (thumbnail ? 'lazy' : 'eager') + '">';
}
function photoCard(item, album = false) {
  const shape = item.shape === 'portrait' ? ' portrait-frame' : item.shape === 'landscape' ? ' landscape-frame' : '';
  const fit = item.fit === 'contain' ? ' show-whole' : '';
  const attr = album ? 'data-album-id' : 'data-gallery-id';
  return '<button class="polaroid memory-card' + shape + fit + '" ' + attr + '="' + esc(item.id) + '" aria-label="' + esc((item.type === 'video' ? 'Play video: ' : 'View photo: ') + item.caption) + '">' +
    '<span class="photo-slot">' + mediaMarkup(item, true) + '</span><span class="handwritten">' + esc(item.caption) + '</span></button>';
}
function bindMedia(selector, attribute) {
  $$(selector).forEach(button => button.onclick = () => showViewer(button.getAttribute(attribute)));
}

const farewellSlideIds = ['portrait', 'farewell-team', 'team', 'discussion', 'chennai'];
let farewellIndex = 0;
let farewellTimer = null;
let farewellVisible = false;
let farewellManualPause = false;
let farewellHover = false;
let farewellFocus = false;
let farewellObserver = null;
function farewellItems() { return farewellSlideIds.map(byId).filter(item => item && item.type === 'image'); }
function updateFarewellAutoplay() {
  clearTimeout(farewellTimer);
  farewellTimer = null;
  const playing = !reduced && !farewellManualPause && farewellVisible && !document.hidden && !farewellHover && !farewellFocus;
  const toggle = $('#slideshow-toggle');
  if (toggle) {
    toggle.textContent = playing ? '?' : '?';
    toggle.setAttribute('aria-label', playing ? 'Pause slideshow' : 'Play slideshow');
    if (reduced) { toggle.disabled = true; toggle.setAttribute('aria-label', 'Autoplay disabled for reduced motion'); }
  }
  if (playing) farewellTimer = setTimeout(() => {
    showFarewellSlide(farewellIndex + 1);
  }, 4000);
}
function showFarewellSlide(index) {
  const items = farewellItems();
  if (!items.length) return;
  farewellIndex = (index + items.length) % items.length;
  $$('#slideshow-slides .slideshow-slide').forEach((image, position) => {
    const active = position === farewellIndex;
    image.classList.toggle('active', active);
    image.setAttribute('aria-hidden', String(!active));
    image.alt = active ? items[position].alt : '';
  });
  $$('#slideshow-dots button').forEach((dot, position) => {
    if (position === farewellIndex) dot.setAttribute('aria-current', 'true');
    else dot.removeAttribute('aria-current');
  });
  $('#slideshow-open').setAttribute('aria-label', 'Open photo: ' + items[farewellIndex].caption);
  updateFarewellAutoplay();
}
function renderFarewellSlideshow() {
  const items = farewellItems();
  if (!items.length) return;
  $('#slideshow-slides').innerHTML = items.map((item, index) =>
    '<img class="slideshow-slide' + (index === farewellIndex ? ' active' : '') + '" src="' + esc(item.src) + '" alt="' + (index === farewellIndex ? esc(item.alt) : '') + '" aria-hidden="' + (index !== farewellIndex) + '" loading="' + (index === 0 ? 'eager' : 'lazy') + '">'
  ).join('');
  $('#slideshow-dots').innerHTML = items.map((item, index) =>
    '<button type="button" aria-label="Show photo ' + (index + 1) + ': ' + esc(item.caption) + '" aria-current="' + (index === farewellIndex) + '"></button>'
  ).join('');
  $('#slideshow-prev').onclick = () => showFarewellSlide(farewellIndex - 1);
  $('#slideshow-next').onclick = () => showFarewellSlide(farewellIndex + 1);
  $('#slideshow-open').onclick = () => showViewer(items[farewellIndex].id);
  $('#slideshow-toggle').onclick = () => {
    if (reduced) return;
    farewellManualPause = !farewellManualPause;
    updateFarewellAutoplay();
  };
  $$('#slideshow-dots button').forEach((dot, index) => dot.onclick = () => showFarewellSlide(index));
  const frame = $('#farewell-slideshow');
  if (!farewellObserver) {
    frame.addEventListener('mouseenter', () => { farewellHover = true; updateFarewellAutoplay(); });
    frame.addEventListener('mouseleave', () => { farewellHover = false; updateFarewellAutoplay(); });
    frame.addEventListener('focusin', () => { farewellFocus = true; updateFarewellAutoplay(); });
    frame.addEventListener('focusout', event => {
      if (!frame.contains(event.relatedTarget)) { farewellFocus = false; updateFarewellAutoplay(); }
    });
    document.addEventListener('visibilitychange', updateFarewellAutoplay);
    farewellObserver = new IntersectionObserver(entries => {
      farewellVisible = entries[0].isIntersecting;
      updateFarewellAutoplay();
    }, {threshold:.15});
    farewellObserver.observe($('#next'));
  }
  showFarewellSlide(farewellIndex);
}

function renderHero() {
  $$('[data-media-id]').forEach(button => {
    const item = byId(button.dataset.mediaId);
    if (!item) return;
    button.classList.toggle('show-whole', item.fit === 'contain');
    button.querySelector('.photo-slot').innerHTML = mediaMarkup(item);
    button.querySelector('.handwritten').textContent = item.caption;
    button.setAttribute('aria-label', 'View photo: ' + item.caption);
    button.onclick = () => showViewer(item.id);
  });
  renderFarewellSlideshow();
}
function renderGallery() {
  const items = data.photos.filter(item => item.placement === 'gallery' || item.placement === 'upload');
  const shown = expanded ? items : items.slice(0, 6);
  $('#gallery').innerHTML = shown.map(item => photoCard(item)).join('') +
    (items.length > 6 ? '<button class="real-memories text-button" id="view-all" aria-expanded="' + expanded + '">' + (expanded ? 'Show fewer memories ↑' : 'View all memories (' + items.length + ') ↓') + '</button>' : '') +
    '<button class="real-memories text-button" id="real-memories">Open the photo album ↗</button>';
  bindMedia('[data-gallery-id]', 'data-gallery-id');
  observeCards();
  const toggle = $('#view-all');
  if (toggle) toggle.onclick = () => { expanded = !expanded; renderGallery(); };
  $('#real-memories').onclick = album;
}
function allLetters() {
  const list = new Map(data.letters.map(letter => [letter.id, {...letter, authorName:letter.name, message:letter.text}]));
  localNotes.forEach(note => list.set(note.id, {...note, name:note.authorName, text:note.message, local:true}));
  return [...list.values()];
}
function renderLetters() {
  const letters = allLetters();
  $('#letters-grid').innerHTML = letters.map((letter, index) =>
    '<button class="envelope" data-letter="' + index + '" aria-label="Read note from ' + esc(letter.authorName || letter.name) + '"><span class="seal">' + (letter.id === 'dharani' ? '♡' : '♡') + '</span><span class="name">Open a note<small>FROM ' + esc(letter.authorName || letter.name) + '</small></span><span class="envelope-flap" aria-hidden="true"></span><span class="letter-card" aria-hidden="true"></span></button>'
  ).join('') + '<button class="envelope" id="new-letter" aria-label="Write your own note"><span class="seal">+</span><span class="name">Leave a note<small>YOUR WORDS, YOUR MEMORIES</small></span></button>' +
    '<button class="envelope" id="album-letter" aria-label="Open the photo album"><span class="seal">♡</span><span class="name">Our memories<small>OPEN THE PHOTO ALBUM</small></span></button>';
  $$('[data-letter]').forEach(button => button.onclick = () => {
    if (envelopeState !== 'closed') return;
    const letter = letters[Number(button.dataset.letter)];
    const owner = letter.localOwnerId === localOwnerId;
    const showLetter = () => {
      open('<span class="eyebrow">A LETTER, JUST FOR YOU</span><h2>' + esc(letter.title) + '</h2><p>' + esc(letter.message || letter.text) + '</p><p class="signature">With love, ' + esc(letter.authorName || letter.name) + ' ♡</p>' +
        (owner ? '<button class="button secondary note-edit" id="edit-my-note">Edit my note</button>' : ''));
      envelopeState = 'open';
      activeEnvelope.classList.remove('opening');
      activeEnvelope.classList.add('is-open');
      const title = $('#modal-body h2');
      if (title) { title.tabIndex = -1; title.focus({preventScroll:true}); }
      if (owner) $('#edit-my-note').onclick = () => {
        const returnEnvelope = activeEnvelope;
        modal.close();
        resetActiveEnvelope();
        noteForm(letter);
        $('#note-cancel').onclick = () => { close(); if (returnEnvelope?.isConnected) returnEnvelope.focus(); };
      };
    };
    activeEnvelope = button;
    pendingLetter = showLetter;
    envelopeState = 'opening';
    activeEnvelope.classList.add('opening');
    if (reduced) showLetter();
    else {
      envelopeOpenTimer = setTimeout(() => {
        envelopeOpenTimer = null;
        if (activeEnvelope === button && envelopeState === 'opening' && !closingEnvelope) showLetter();
      }, 500);
    }
  });
  $('#new-letter').onclick = () => noteForm();
  $('#album-letter').onclick = album;
}
function render() { renderHero(); renderGallery(); renderLetters(); }

const legacyDharaniText = "Kaustiki, namma first Chennai-la meet pannom. Aana Tiny Magiq project-la serndhu work pannumbodhuthaan nalla friends aanom.\n\nEnakku enna doubt irundhaalum, ethana thadava kettaalum, romba porumaiya explain pannuveenga. Ungalukku therinjatha thayangama share panra unga character enakku romba pidikkum.\n\nNeenga enakku oru nalla friend. Ungalukku pidicha AI, ML field-la C-DAC-la work panna porathu romba sandhosham. All the best, Kaustiki! Kandippa touch-la iruppom. Thank you for everything!";
function mergeSaved(saved) {
  if (!saved || !Array.isArray(saved.photos) || !Array.isArray(saved.letters)) return;
  const defaultIds = new Set(defaults.photos.map(item => item.id));
  const defaultSources = new Set(defaults.photos.map(item => item.src));
  const legacySources = new Set(['assets/team.jpg', 'assets/kaustiki.jpg']);
  const seenIds = new Set(defaultIds), seenSources = new Set(defaultSources);
  const additions = saved.photos.filter(item => {
    if (!item || !item.src || legacySources.has(item.src) || seenSources.has(item.src) || (item.id && seenIds.has(item.id))) return false;
    seenSources.add(item.src);
    if (item.id) seenIds.add(item.id);
    return true;
  }).map(item => ({...item, id: item.id || newId(), placement: 'upload', type: item.type === 'video' ? 'video' : 'image'}));
  data.photos = defaults.photos.concat(additions);
  const isOriginalDharani = item => item.name === 'Dharani' && item.title === 'From colleague to friend' && item.text === legacyDharaniText;
  const savedDharani = saved.letters.find(item => item && item.id === 'dharani');
  const baseLetters = defaults.letters.map(base =>
    base.id === 'dharani' && savedDharani && !isOriginalDharani(savedDharani) && savedDharani.text !== base.text
      ? {...base, text: repairDharaniUnicode(savedDharani.text)}
      : base
  );
  const defaultLetterIds = new Set(defaults.letters.map(item => item.id));
  const otherLetters = saved.letters.filter(item => item && item.name && item.text && !defaultLetterIds.has(item.id) &&
    !isOriginalDharani(item) &&
    !defaults.letters.some(base => base.name === item.name && base.title === item.title && base.text === item.text))
    .map(item => ({...item, id: item.id || newId()}));
  data.letters = baseLetters.concat(otherLetters);
}
function persist() {
  return new Promise((resolve, reject) => {
    if (!db) return reject(Error('Storage unavailable'));
    const transaction = db.transaction('memories', 'readwrite');
    transaction.objectStore('memories').put(data, 'book');
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}
try {
  const request = indexedDB.open('kaustiki-scrapbook-v1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('memories');
  request.onsuccess = () => {
    db = request.result;
    const read = db.transaction('memories').objectStore('memories').get('book');
    read.onsuccess = () => {
      mergeSaved(read.result);
      if (read.result) persist().catch(() => {});
      const noteStore = db.transaction('memories').objectStore('memories');
      const noteRead = noteStore.get('local-notes');
      noteRead.onsuccess = () => {
        localNotes = Array.isArray(noteRead.result) ? noteRead.result : [];
        if (!localStorage.getItem(notesMigrationKey)) {
          localNotes = localNotes.map(note => ({...note, localOwnerId:note.localOwnerId || null}));
          localStorage.setItem(notesMigrationKey, '1');
        }
        renderLetters();
      };
      render();
    };
  };
} catch { console.warn('Local storage unavailable'); }
async function saveNotice() {
  try { await persist(); toast('Saved in this browser ♡'); }
  catch { toast('Added for this session. Download the book to keep it.'); }
}

function showViewer(id) {
  const index = data.photos.findIndex(item => item.id === id);
  if (index < 0) return;
  viewerIndex = index;
  renderViewer();
}
function moveViewer(direction) {
  viewerIndex = (viewerIndex + direction + data.photos.length) % data.photos.length;
  renderViewer();
}
function renderViewer() {
  const item = data.photos[viewerIndex];
  open('<div class="viewer"><span class="eyebrow">' + (item.type === 'video' ? 'A REAL CLIP' : 'A REAL MEMORY') + '</span><div class="viewer-media">' + mediaMarkup(item) + '</div><p class="handwritten">' + esc(item.caption) + '</p><div class="modal-actions"><button class="button secondary" id="viewer-prev" aria-label="Previous memory">← Previous</button><span>' + (viewerIndex + 1) + ' / ' + data.photos.length + '</span><button class="button primary" id="viewer-next" aria-label="Next memory">Next →</button></div></div>');
  $('#viewer-prev').onclick = () => moveViewer(-1);
  $('#viewer-next').onclick = () => moveViewer(1);
}
function album() {
  open('<span class="eyebrow">OUR REAL MEMORIES</span><h2>The moments we keep.</h2><div class="album-grid">' + data.photos.map(item => photoCard(item, true)).join('') + '</div><p>Photos and clips from the team. Add your own through Personalise.</p>');
  bindMedia('[data-album-id]', 'data-album-id');
}
const chapters = [
  {media:'chennai', label:'OUR CHENNAI BEGINNING', title:'Every story starts with hello.', text:'Our journey began on 15 March 2026 in Chennai. The memories in this scrapbook kept growing after that first meeting.'},
  {media:'work', label:'THE TINY MAGIQ CHAPTER', title:'More than colleagues.', text:'The projects, the questions, the patient explanations, and a friendship along the way.'},
  {media:'portrait', label:'YOUR NEXT CHAPTER', title:'Here’s to you, Kaustiki.', text:'Wishing you a wonderful journey at C-DAC. Keep following your curiosity. We’re cheering for you.'}
];
function showChapter() {
  const chapter = chapters[storyIndex];
  const item = byId(chapter.media);
  open('<span class="eyebrow">' + chapter.label + '</span><div class="story-photo">' + mediaMarkup(item) + '</div><h2>' + chapter.title + '</h2><p>' + chapter.text + '</p><div class="modal-actions"><button class="button secondary" id="story-prev">Previous</button><span>' + (storyIndex + 1) + ' / ' + chapters.length + '</span><button class="button primary" id="story-next">' + (storyIndex === chapters.length - 1 ? 'Celebrate' : 'Next chapter') + '</button></div>');
  $('#story-prev').disabled = storyIndex === 0;
  $('#story-prev').onclick = () => { storyIndex--; showChapter(); };
  $('#story-next').onclick = () => { if (storyIndex === chapters.length - 1) celebrate(); else { storyIndex++; showChapter(); } };
}
$('#story').onclick = () => { storyIndex = 0; showChapter(); };

function editor() {
  const uploaded = data.photos.filter(item => item.placement === 'upload');
  open('<div class="editor"><span class="eyebrow">MAKE IT YOURS</span><h2>Little things to keep.</h2><p class="help">Add your photos, clips and notes in this browser.</p><label for="media">Add photos or clips</label><input id="media" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" multiple><p class="help">Up to 10 personal memories. Images: 8 MB each. Videos: 20 MB each.</p><label for="caption">Caption for your upload</label><input id="caption" maxlength="90" placeholder="A moment we?ll always remember"><button id="add-media" class="button primary" style="margin-top:15px">Add memories</button><div id="media-list">' +
    uploaded.map(item => '<div class="saved-item"><span>' + esc(item.caption) + '</span><button data-remove-photo="' + esc(item.id) + '">Remove</button></div>').join('') +
    '</div><hr><button class="button secondary" id="write-local-note">Leave a note</button><p class="help">Legacy notes remain readable and are not editable in this browser.</p><hr><button class="button secondary" id="export-editor">Download updated book</button></div>');
  $('#add-media').onclick = addMedia;
  $('#write-local-note').onclick = () => noteForm();
  $$('[data-remove-photo]').forEach(button => button.onclick = async () => {
    data.photos = data.photos.filter(item => item.id !== button.dataset.removePhoto);
    renderGallery();
    await saveNotice();
    editor();
  });
  $('#export-editor').onclick = downloadBook;
}

async function storeLocalNotes() {
  return new Promise((resolve,reject) => {
    if (!db) return reject(Error('Browser storage is not ready.'));
    const tx=db.transaction('memories','readwrite');
    tx.objectStore('memories').put(localNotes,'local-notes');
    tx.oncomplete=resolve;
    tx.onerror=()=>reject(tx.error || Error('Could not save this note.'));
  });
}
function noteForm(note=null) {
  const editing=Boolean(note);
  if (editing && note.localOwnerId !== localOwnerId) return;
  open('<div class="editor note-form"><span class="eyebrow">' + (editing?'EDIT MY NOTE':'LEAVE A NOTE') + '</span><h2>' + (editing?'Your words, updated.':'A note for Kaustiki.') + '</h2><form id="local-note-form"><label for="note-name">Your name</label><input id="note-name" maxlength="50" required value="' + esc(editing?note.authorName:'') + '"><label for="note-title">Title</label><input id="note-title" maxlength="90" required value="' + esc(editing?note.title:'') + '"><label for="note-message">Message</label><textarea id="note-message" maxlength="5000" required>' + esc(editing?note.message:'') + '</textarea><p id="note-status" role="status"></p><div class="note-actions"><button class="button primary" type="submit">' + (editing?'Save changes':'Save note') + '</button><button class="button secondary" type="button" id="note-cancel">Cancel</button></div></form></div>');
  $('#note-cancel').onclick=close;
  $('#local-note-form').onsubmit=async event=>{
    event.preventDefault();
    const authorName=$('#note-name').value.trim(),title=$('#note-title').value.trim(),message=$('#note-message').value.trim();
    if(!authorName||!title||!message)return;
    const button=$('#local-note-form button[type="submit"]');
    button.disabled=true;$('#note-status').textContent='Saving?';
    try {
      if(editing) {
        const index=localNotes.findIndex(item=>item.id===note.id && item.localOwnerId===localOwnerId);
        if(index<0)throw Error('This browser does not own that note.');
        localNotes[index]={...localNotes[index],authorName,title,message,updatedAt:new Date().toISOString()};
      } else {
        localNotes.push({id:crypto.randomUUID(),authorName,title,message,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),localOwnerId});
      }
      await storeLocalNotes();
      renderLetters();
      toast(editing?'Changes saved in this browser ?':'Your note is saved in this browser ?');
      close();
      if(editing) {
        const saved=localNotes.find(item=>item.id===note.id);
        open('<span class="eyebrow">A LETTER, JUST FOR YOU</span><h2>'+esc(saved.title)+'</h2><p>'+esc(saved.message)+'</p><p class="signature">With love, '+esc(saved.authorName)+' ?</p><button class="button secondary note-edit" id="edit-my-note">Edit my note</button>');
        $('#edit-my-note').onclick=()=>noteForm(saved);
      }
    } catch(error) {
      $('#note-status').textContent=error.message || 'Could not save. Your text is still here; please retry.';
      button.disabled=false;
    }
  };
}
async function addMedia() {
  const files = [...$('#media').files], caption = $('#caption').value.trim();
  if (!files.length) return toast('Choose a photo or clip first');
  if (data.photos.filter(item => item.placement === 'upload').length + files.length > 10) return toast('Keep up to 10 personal memories.');
  for (const file of files) {
    if (!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(file.type)) return toast('Please use JPG, PNG, WebP, MP4 or WebM.');
    if (file.size > (file.type.startsWith('video') ? 20 : 8) * 1024 * 1024) return toast('This file is too large. Please choose a smaller copy.');
  }
  $('#add-media').disabled = true;
  try {
    const additions = await Promise.all(files.map(async (file, index) => ({
      id:newId(),
      src:await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      }),
      caption:caption ? (files.length > 1 ? caption + ' · ' + (index + 1) : caption) : file.name.replace(/\.[^.]+$/, ''),
      alt:caption || file.name.replace(/\.[^.]+$/, ''),
      type:file.type.startsWith('video') ? 'video' : 'image',
      placement:'upload'
    })));
    data.photos.push(...additions);
    renderGallery();
    await saveNotice();
    editor();
  } catch { toast('Could not read the file. Please try another.'); $('#add-media').disabled = false; }
}
$('#edit').onclick = editor;

function celebrate() {
  open('<div class="surprise"><span class="eyebrow">YOUR PEOPLE ARE CHEERING FOR YOU</span><div class="waving" aria-hidden="true"><span>👋</span><span>💛</span><span>👋</span></div><h2>Go make a little<br><em>more magic.</em></h2><p>Thank you for your kindness, your patience,<br>and every little moment we shared.</p><p class="handwritten">All the best, Kaustiki.<br>Always stay in touch. ♡</p><button class="button primary" id="replay">Celebrate again ✨</button></div>');
  $('#replay').onclick = confetti;
  confetti();
}
$('#celebrate').onclick = celebrate;
function confetti() {
  if (reduced) return;
  const canvas = $('#confetti'), ctx = canvas.getContext('2d');
  canvas.width = innerWidth; canvas.height = innerHeight;
  const pieces = Array.from({length:130}, () => ({x:Math.random()*canvas.width,y:-Math.random()*canvas.height,v:2+Math.random()*4,w:4+Math.random()*7,r:Math.random()*6,color:['#c6a1d2','#daa34c','#edb5ad','#753b68','#f1d79f'][Math.floor(Math.random()*5)]}));
  let tick = 0;
  function frame() {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (const piece of pieces) {
      piece.y += piece.v; piece.x += Math.sin(tick/25+piece.r);
      ctx.save(); ctx.translate(piece.x,piece.y); ctx.rotate(piece.r+tick/35);
      ctx.fillStyle = piece.color; ctx.fillRect(0,0,piece.w,piece.w*.5); ctx.restore();
    }
    if (tick++ < 260) requestAnimationFrame(frame);
    else ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  frame();
}
$('#sound').onclick = async () => {
  if (soundTimer) { clearInterval(soundTimer); soundTimer = null; await audioCtx.suspend(); $('#sound').textContent = '♫ Sound off'; return; }
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    await audioCtx.resume();
    let index = 0;
    const notes = [261.63,329.63,392,523.25,440,392,329.63,293.66];
    const play = () => {
      const oscillator = audioCtx.createOscillator(), gain = audioCtx.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = notes[index++ % notes.length];
      gain.gain.setValueAtTime(0,audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(.035,audioCtx.currentTime+.04);
      gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+1.5);
      oscillator.connect(gain); gain.connect(audioCtx.destination);
      oscillator.start(); oscillator.stop(audioCtx.currentTime+1.6);
    };
    play(); soundTimer = setInterval(play,650); $('#sound').textContent = '♫ Sound on';
  } catch { toast('Sound is not available in this browser.'); }
};

async function toData(src) {
  if (src.startsWith('data:')) return src;
  const response = await fetch(src);
  if (!response.ok) throw Error('Asset unavailable: ' + src);
  let blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
async function downloadBook() {
  toast('Preparing your memory book…');
  try {
    const clone = document.documentElement.cloneNode(true);
    clone.querySelector('dialog').removeAttribute('open');
    clone.querySelector('#modal-body').innerHTML = '';
    clone.querySelector('#toast').textContent = '';
    clone.querySelector('#toast').className = '';
    clone.querySelectorAll('.reveal').forEach(item => item.classList.add('visible'));
    const copies = structuredClone(data);
    copies.letters = structuredClone(allLetters());
    const assets = {};
    const paths = [...new Set(defaults.photos.map(item => item.src).concat(['assets/logo.webp','assets/scrapbook-art.png','assets/botanical.svg']))];
    for (const path of paths) assets[path] = await toData(path);
    for (const item of copies.photos) if (assets[item.src]) item.src = assets[item.src];
    clone.querySelector('#memory-data').textContent = JSON.stringify({...copies}).replace(/</g,'\\u003c');
    for (const element of clone.querySelectorAll('[src]')) {
      const src = element.getAttribute('src');
      if (assets[src]) element.setAttribute('src', assets[src]);
    }
    clone.querySelector('link[rel="icon"]').href = assets['assets/logo.webp'];
    for (const link of [...clone.querySelectorAll('link[rel="stylesheet"]')]) {
      let css = await (await fetch(link.getAttribute('href'))).text();
      for (const [path, uri] of Object.entries(assets)) css = css.split(path).join(uri);
      const style = document.createElement('style');
      style.textContent = css;
      link.replaceWith(style);
    }
    const sourceScript = document.querySelector('script[src="app.js"]') ? await (await fetch('app.js')).text() : document.querySelector('#app-inline').textContent;
    const script = document.createElement('script');
    script.id = 'app-inline';
    script.textContent = sourceScript;
    (clone.querySelector('script[src="app.js"]') || clone.querySelector('#app-inline')).replaceWith(script);
    const url = URL.createObjectURL(new Blob(['<!doctype html>\n' + clone.outerHTML], {type:'text/html'}));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'Celebrating-Kaustiki.html'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url),30000);
    toast('Your memory book is ready to keep.');
  } catch (error) {
    console.error('Memory book export failed', error);
    toast('Could not export right now. Please retry while online.');
  }
}
$('#download').onclick = downloadBook;


const cardObserver = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) {
    entry.target.classList.add('in-view');
    cardObserver.unobserve(entry.target);
  }
}), {threshold:.08});
function observeCards() {
  $$('.gallery .memory-card').forEach((card, index) => {
    card.classList.add('scroll-card');
    card.style.setProperty('--stagger', (index % 6) * 80 + 'ms');
    if (reduced) card.classList.add('in-view');
    else cardObserver.observe(card);
  });
}
if (!reduced) {
  document.body.classList.add('motion');
  $('.card-future').addEventListener('animationend', event => {
    if (event.animationName === 'cardEnter') document.body.classList.add('settled');
  }, {once:true});
  document.addEventListener('visibilitychange', () => document.body.classList.toggle('tab-hidden', document.hidden));
  const heroObserver = new IntersectionObserver(entries => {
    document.body.classList.toggle('hero-offscreen', !entries[0].isIntersecting);
  }, {threshold:0});
  heroObserver.observe($('#home'));
  if (matchMedia('(pointer:fine)').matches) {
    const collage = $('.collage');
    let frame = 0, x = 0, y = 0;
    collage.addEventListener('pointermove', event => {
      const rect = collage.getBoundingClientRect();
      x = ((event.clientX - rect.left) / rect.width - .5) * 12;
      y = ((event.clientY - rect.top) / rect.height - .5) * 10;
      if (!frame) frame = requestAnimationFrame(() => {
        collage.style.setProperty('--pointer-x', x.toFixed(1) + 'px');
        collage.style.setProperty('--pointer-y', y.toFixed(1) + 'px');
        frame = 0;
      });
    });
    collage.addEventListener('pointerleave', () => {
      x = y = 0;
      collage.style.setProperty('--pointer-x', '0px');
      collage.style.setProperty('--pointer-y', '0px');
    });
  }
}

render();

document.documentElement.classList.add('js');
const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
}), {threshold:.08});
$$('.reveal').forEach(element => observer.observe(element));
addEventListener('scroll', () => {
  $('#progress').style.width = (scrollY / Math.max(1,document.documentElement.scrollHeight-innerHeight) * 100) + '%';
}, {passive:true});
