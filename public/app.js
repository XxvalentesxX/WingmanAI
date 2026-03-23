/**
 * WingmanAI - Frontend Application
 * Vanilla JavaScript - No frameworks
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const form = document.getElementById('analyze-form');
  const submitBtn = document.getElementById('submit-btn');
  const btnText = submitBtn.querySelector('.btn-text');
  const btnLoading = submitBtn.querySelector('.btn-loading');
  const chatTextarea = document.getElementById('chat-text');
  const imageInput = document.getElementById('image-input');
  const uploadArea = document.getElementById('upload-area');
  const uploadContent = uploadArea.querySelector('.upload-content');
  const imagePreview = document.getElementById('image-preview');
  const previewImg = document.getElementById('preview-img');
  const removeImageBtn = document.getElementById('remove-image');
  const resultsContainer = document.getElementById('results');
  const errorMessage = document.getElementById('error-message');
  const errorText = document.getElementById('error-text');
  const copyBtn = document.getElementById('copy-btn');
  const newAnalysisBtn = document.getElementById('new-analysis-btn');

  // Result elements
  const resultEstado = document.getElementById('result-estado');
  const resultInteresUsuario = document.getElementById('result-interes-usuario');
  const resultInteresOtra = document.getElementById('result-interes-otra');
  const errorSection = document.getElementById('error-section');
  const resultError = document.getElementById('result-error');
  const resultRespuesta = document.getElementById('result-respuesta');
  const resultModelo = document.getElementById('result-modelo');

  // State
  let selectedImage = null;

  // ============ Image Upload Handling ============

  // Drag and drop events
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    uploadArea.addEventListener(eventName, preventDefaults, false);
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  ['dragenter', 'dragover'].forEach(eventName => {
    uploadArea.addEventListener(eventName, () => {
      uploadArea.classList.add('dragover');
    }, false);
  });

  ['dragleave', 'drop'].forEach(eventName => {
    uploadArea.addEventListener(eventName, () => {
      uploadArea.classList.remove('dragover');
    }, false);
  });

  uploadArea.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleImageFile(files[0]);
    }
  });

  // File input change
  imageInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleImageFile(e.target.files[0]);
    }
  });

  // Handle image file
  function handleImageFile(file) {
    if (!file.type.startsWith('image/')) {
      showError('Por favor selecciona un archivo de imagen válido');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      showError('La imagen es demasiado grande. Máximo 10MB.');
      return;
    }

    selectedImage = file;

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => {
      previewImg.src = e.target.result;
      uploadContent.style.display = 'none';
      imagePreview.style.display = 'block';
    };
    reader.readAsDataURL(file);
  }

  // Remove image
  removeImageBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    selectedImage = null;
    imageInput.value = '';
    previewImg.src = '';
    imagePreview.style.display = 'none';
    uploadContent.style.display = 'flex';
  });

  // ============ Form Submission ============

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const chatText = chatTextarea.value.trim();
    const gender = document.getElementById('gender').value;
    const personality = document.querySelector('input[name="personality"]:checked').value;

    // Validation
    if (!chatText && !selectedImage) {
      showError('Por favor ingresa una conversación o sube una imagen');
      return;
    }

    // Hide previous results/errors
    hideError();
    resultsContainer.style.display = 'none';

    // Show loading state
    setLoading(true);

    try {
      // Prepare form data
      const formData = new FormData();
      formData.append('text', chatText);
      formData.append('gender', gender);
      formData.append('personality', personality);

      if (selectedImage) {
        formData.append('image', selectedImage);
      }

      console.log('========== REQUEST TO /analyze ==========');
      console.log('Text:', chatText ? 'Yes' : 'No');
      console.log('Image:', selectedImage ? selectedImage.name : 'No');
      console.log('Gender:', gender);
      console.log('Personality:', personality);
      console.log('==========================================');

      // Make API call
      const response = await fetch('/analyze', {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      console.log('========== RESPONSE FROM /analyze ==========');
      console.log(JSON.stringify(data, null, 2));
      console.log('============================================');

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Error al analizar la conversación');
      }

      // Display results
      displayResults(data);

    } catch (error) {
      console.error('Error:', error);
      showError(error.message || 'Error al procesar la solicitud');
    } finally {
      setLoading(false);
    }
  });

  // ============ Display Results ============

  function displayResults(data) {
    const analysis = data.analysis;

    // Set estado with appropriate class
    resultEstado.textContent = analysis.estado || 'No detectado';
    resultEstado.className = 'stat-value ' + getStatusClass(analysis.estado);

    // Set interest levels
    resultInteresUsuario.textContent = analysis.interesUsuario || 'No detectado';
    resultInteresUsuario.className = 'stat-value ' + getInterestClass(analysis.interesUsuario);

    resultInteresOtra.textContent = analysis.interesOtraPersona || 'No detectado';
    resultInteresOtra.className = 'stat-value ' + getInterestClass(analysis.interesOtraPersona);

    // Set error if exists
    if (analysis.errorClave && analysis.errorClave.toLowerCase() !== 'ninguno' && analysis.errorClave !== '-') {
      errorSection.style.display = 'block';
      resultError.textContent = analysis.errorClave;
    } else {
      errorSection.style.display = 'none';
    }

    // Set suggested response
    resultRespuesta.textContent = analysis.respuestaSugerida || analysis.raw || 'No se generó respuesta';

    // Set model
    resultModelo.textContent = data.modelo || 'Desconocido';

    // Show results
    resultsContainer.style.display = 'block';
    resultsContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function getStatusClass(status) {
    if (!status) return '';
    const s = status.toLowerCase();
    if (s.includes('fluida') || s.includes('buena')) return 'fluida';
    if (s.includes('neutral')) return 'neutral';
    if (s.includes('seca') || s.includes('forzada')) return 'seca';
    return '';
  }

  function getInterestClass(interest) {
    if (!interest) return '';
    const i = interest.toLowerCase();
    if (i.includes('alto') || i.includes('high')) return 'alto';
    if (i.includes('medio') || i.includes('medium')) return 'medio';
    if (i.includes('bajo') || i.includes('low')) return 'bajo';
    return '';
  }

  // ============ Copy Functionality ============

  copyBtn.addEventListener('click', async () => {
    const text = resultRespuesta.textContent;
    
    try {
      await navigator.clipboard.writeText(text);
      
      // Visual feedback
      const originalText = copyBtn.innerHTML;
      copyBtn.innerHTML = `
        <svg class="copy-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polyline points="20,6 9,17 4,12" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        Copiado
      `;
      copyBtn.style.background = '#22c55e';
      
      setTimeout(() => {
        copyBtn.innerHTML = originalText;
        copyBtn.style.background = '';
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
      // Fallback for older browsers
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  });

  // ============ New Analysis ============

  newAnalysisBtn.addEventListener('click', () => {
    // Reset form
    form.reset();
    
    // Clear image
    selectedImage = null;
    imageInput.value = '';
    previewImg.src = '';
    imagePreview.style.display = 'none';
    uploadContent.style.display = 'flex';
    
    // Hide results
    resultsContainer.style.display = 'none';
    hideError();
    
    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
    
    // Focus textarea
    chatTextarea.focus();
  });

  // ============ Utility Functions ============

  function setLoading(loading) {
    submitBtn.disabled = loading;
    btnText.style.display = loading ? 'none' : 'inline';
    btnLoading.style.display = loading ? 'flex' : 'none';
  }

  function showError(message) {
    errorText.textContent = message;
    errorMessage.style.display = 'flex';
  }

  function hideError() {
    errorMessage.style.display = 'none';
  }

  // ============ Textarea Auto-resize ============

  chatTextarea.addEventListener('input', () => {
    chatTextarea.style.height = 'auto';
    chatTextarea.style.height = Math.min(chatTextarea.scrollHeight, 400) + 'px';
  });
});
