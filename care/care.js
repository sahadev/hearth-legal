(function () {
  'use strict';

  var state = { jobId: null, busy: false };

  var visitCard = document.getElementById('visit-card');
  var emptyTitle = document.getElementById('empty-title');
  var emptyDetail = document.getElementById('empty-detail');
  var proAvatar = document.getElementById('pro-avatar');
  var proName = document.getElementById('pro-name');
  var serviceTitle = document.getElementById('service-title');
  var slotPill = document.getElementById('slot-pill');
  var statusPill = document.getElementById('status-pill');
  var channelPill = document.getElementById('channel-pill');
  var channelLabel = document.getElementById('channel-label');
  var recent = document.getElementById('recent');
  var recentList = document.getElementById('recent-list');
  var toast = document.getElementById('toast');
  var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-action]'));

  function setToast(message, isError) {
    toast.textContent = message || '';
    if (isError) toast.classList.add('error');
    else toast.classList.remove('error');
  }

  function bridgeAvailable() {
    return !!(window.hearthBridge && typeof window.hearthBridge.callHandler === 'function' && window.hearthBridge.isNativeAvailable());
  }

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      if (!bridgeAvailable()) {
        reject(new Error('Open this page in the Hearth app to talk to your pro.'));
        return;
      }
      window.hearthBridge.callHandler(method, params || {}, function (raw) {
        var response;
        try { response = JSON.parse(raw); } catch (_) {
          reject(new Error('Unexpected response from the app.'));
          return;
        }
        if (response && response.code === 0) resolve(response.payload);
        else reject(new Error((response && response.reason) || 'Request failed.'));
      });
    });
  }

  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'H';
    return parts.slice(0, 2).map(function (part) { return part.charAt(0).toUpperCase(); }).join('');
  }

  function statusText(status) {
    switch (status) {
      case 'accepted': return 'Confirmed';
      case 'in_progress': return 'In progress';
      case 'pending': return 'Waiting';
      case 'completed': return 'Completed';
      case 'cancelled': return 'Cancelled';
      default: return status || '';
    }
  }

  function render(session) {
    if (!session || !session.isSignedIn) {
      state.jobId = null;
      visitCard.setAttribute('data-state', 'empty');
      emptyTitle.textContent = 'Sign in to see your visit';
      emptyDetail.textContent = 'Sign in on the Hearth app, then return here.';
      return;
    }

    var job = session.activeJob;
    if (!job) {
      state.jobId = null;
      visitCard.setAttribute('data-state', 'empty');
      emptyTitle.textContent = 'No confirmed visit right now';
      emptyDetail.textContent = 'Book a visit in the app. Once your pro confirms, you can message or call them from here.';
      return;
    }

    state.jobId = job.id;
    visitCard.setAttribute('data-state', 'active');
    proAvatar.textContent = initials(job.proName);
    proName.textContent = job.proName || 'Your pro';
    serviceTitle.textContent = job.serviceTitle || '';
    slotPill.textContent = job.slotLabel || '';
    statusPill.textContent = statusText(job.status);
    channelLabel.textContent = session.imChannel || 'Connecting';
    if (session.imChannel === 'Connected') channelPill.classList.add('live');
    else channelPill.classList.remove('live');

    var messages = Array.isArray(session.messages) ? session.messages : [];
    if (messages.length) {
      recent.hidden = false;
      recentList.innerHTML = '';
      messages.slice(-3).forEach(function (message) {
        var item = document.createElement('li');
        item.className = message.sender === 'pro' ? 'pro' : 'you';
        item.textContent = (message.sender === 'pro' ? (job.proName || 'Pro') + ': ' : 'You: ') + message.text;
        recentList.appendChild(item);
      });
    } else {
      recent.hidden = true;
      recentList.innerHTML = '';
    }
  }

  function refresh() {
    if (!bridgeAvailable()) {
      visitCard.setAttribute('data-state', 'unavailable');
      emptyTitle.textContent = 'Open in the Hearth app';
      emptyDetail.textContent = 'Visit messages and calls are available inside the Hearth app.';
      visitCard.setAttribute('data-state', 'empty');
      buttons.forEach(function (button) { button.disabled = true; });
      return;
    }
    setToast('');
    call('getSession').then(function (session) {
      render(session);
      buttons.forEach(function (button) { button.disabled = false; });
    }).catch(function (error) {
      visitCard.setAttribute('data-state', 'empty');
      emptyTitle.textContent = 'Visit unavailable';
      emptyDetail.textContent = error.message || 'Could not load your visit.';
    });
  }

  function act(action) {
    if (state.busy) return;
    if (!state.jobId) {
      setToast('Book and confirm a visit first.', true);
      return;
    }
    var method = action === 'chat' ? 'openChat' : 'startAVCall';
    var params = action === 'chat' ? { jobId: state.jobId } : { jobId: state.jobId, type: action === 'voice' ? 1 : 2 };
    state.busy = true;
    buttons.forEach(function (button) { button.disabled = true; });
    setToast(action === 'chat' ? 'Opening messages...' : 'Opening visit call...');
    call(method, params).then(function () {
      setToast('');
    }).catch(function (error) {
      setToast(error.message || 'Could not open that.', true);
    }).then(function () {
      state.busy = false;
      buttons.forEach(function (button) { button.disabled = false; });
    });
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () { act(button.getAttribute('data-action')); });
  });

  document.addEventListener('HearthBridgeReady', refresh);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refresh();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refresh);
  } else {
    refresh();
  }
})();
