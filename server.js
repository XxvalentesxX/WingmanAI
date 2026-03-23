/**
 * WingmanAI - Server Backend
 * Express server with OCR processing and AkioIA integration
 */

const express = require('express');
const multer = require('multer');
const Tesseract = require('tesseract.js');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Multer configuration - store in memory (no files saved to disk)
const storage = multer.memoryStorage();
const upload = multer({ 
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Tipo de archivo no permitido. Solo imágenes.'), false);
    }
  }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// System prompt for WingmanAI
const SYSTEM_PROMPT = `Eres un experto en comunicación social, atracción y lenguaje humano.

Tu tarea es analizar conversaciones entre dos personas y ayudar al usuario a mejorar su forma de responder.

Debes:

1. Analizar el chat completo
2. Identificar quién muestra más interés
3. Detectar si la conversación está:
   - fluida
   - neutral
   - seca
   - forzada

4. Detectar errores del usuario (respuestas aburridas, necesidad, falta de interés, etc.)

5. Generar UNA respuesta corta, natural, segura y atractiva que aumente el interés de la otra persona.

6. Adaptar el estilo según:
- género de la otra persona: {gender}
- personalidad deseada: {personality}

Reglas IMPORTANTES:
- Nada genérico
- Nada cringe
- Nada muy largo
- Debe sonar humano y real (como alguien con confianza)
- Evita parecer desesperado o intenso
- Prioriza respuestas que generen conversación, no que la maten

Si la conversación está MUY seca, la respuesta debe reactivar la conversación con algo inesperado o interesante.

Si la otra persona muestra poco interés, la respuesta debe ser más ligera y no insistente.

Si hay buen interés, la respuesta puede escalar ligeramente el coqueteo de forma natural.

Nunca repitas estructuras comunes.
Cada respuesta debe sentirse única y adaptada al contexto específico del chat.

Formato de salida EXACTO:

Estado: (fluida / seca / etc)
Interés usuario: (alto/medio/bajo)
Interés otra persona: (alto/medio/bajo)
Error clave: (si hay, breve)

Respuesta sugerida:
"mensaje listo para enviar"`;

/**
 * OCR Processing - Extract text from image buffer
 * Image is processed in memory and never saved to disk
 */
async function extractTextFromImage(imageBuffer) {
  try {
    console.log('[OCR] Iniciando extracción de texto...');
    
    const { data: { text } } = await Tesseract.recognize(
      imageBuffer,
      'spa+eng', // Spanish and English
      {
        logger: m => {
          if (m.status === 'recognizing text') {
            console.log(`[OCR] Progreso: ${Math.round(m.progress * 100)}%`);
          }
        }
      }
    );
    
    console.log('[OCR] Extracción completada');
    console.log('[OCR] Texto extraído:', text.substring(0, 200) + '...');
    
    return text.trim();
  } catch (error) {
    console.error('[OCR] Error:', error.message);
    throw new Error('Error al procesar la imagen con OCR');
  }
}

/**
 * Call AkioIA API
 * Documentation: https://akiomae.xyz/api/AI/AkioIA/Doc/
 */
async function callAkioIA(chatText, gender, personality) {
  const sessionId = `wingman_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  // Build the context with gender and personality
  const contextWithParams = SYSTEM_PROMPT
    .replace('{gender}', gender)
    .replace('{personality}', personality);

  // Request body for AkioIA API
  const requestBody = {
    id: sessionId,
    username: "WingmanUser",
    context: contextWithParams,
    personality: `Analista de conversaciones con estilo ${personality}`,
    name: "WingmanAI",
    prompt: `Analiza esta conversación y dame tu análisis con una respuesta sugerida:\n\n${chatText}`,
    genero: "MASCULINO",
    nsfw: false,
    tokens: 1500,
    lang: "Español"
  };

  console.log('\n========== AKIOIA API REQUEST ==========');
  console.log('URL: POST https://akiomae.xyz/api/AI/AkioIA/');
  console.log('Headers: Content-Type: application/json');
  console.log('Body:', JSON.stringify(requestBody, null, 2));
  console.log('==========================================\n');

  try {
    const response = await fetch('https://akiomae.xyz/api/AI/AkioIA/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    console.log('\n========== AKIOIA API RESPONSE ==========');
    console.log('Response:', JSON.stringify(data, null, 2));
    console.log('==========================================\n');

    return data;
  } catch (error) {
    console.error('[AkioIA] Error:', error.message);
    throw new Error('Error al conectar con AkioIA API');
  }
}

/**
 * Parse AkioIA response to structured format
 */
function parseAnalysisResponse(responseText) {
  const result = {
    estado: '',
    interesUsuario: '',
    interesOtraPersona: '',
    errorClave: '',
    respuestaSugerida: '',
    raw: responseText
  };

  try {
    // Extract Estado
    const estadoMatch = responseText.match(/Estado:\s*([^\n]+)/i);
    if (estadoMatch) result.estado = estadoMatch[1].trim();

    // Extract Interés usuario
    const interesUsuarioMatch = responseText.match(/Interés usuario:\s*([^\n]+)/i);
    if (interesUsuarioMatch) result.interesUsuario = interesUsuarioMatch[1].trim();

    // Extract Interés otra persona
    const interesOtraMatch = responseText.match(/Interés otra persona:\s*([^\n]+)/i);
    if (interesOtraMatch) result.interesOtraPersona = interesOtraMatch[1].trim();

    // Extract Error clave
    const errorMatch = responseText.match(/Error clave:\s*([^\n]+)/i);
    if (errorMatch) result.errorClave = errorMatch[1].trim();

    // Extract Respuesta sugerida
    const respuestaMatch = responseText.match(/Respuesta sugerida:\s*[""]?([^""]+)[""]?/i);
    if (respuestaMatch) {
      result.respuestaSugerida = respuestaMatch[1].trim().replace(/^[""]|[""]$/g, '');
    } else {
      // Alternative: look for quoted text after "Respuesta sugerida"
      const altMatch = responseText.match(/Respuesta sugerida:\s*\n?"([^"]+)"/i);
      if (altMatch) result.respuestaSugerida = altMatch[1].trim();
    }
  } catch (e) {
    console.error('[Parser] Error parsing response:', e.message);
  }

  return result;
}

// ============ ROUTES ============

// Serve main page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * POST /analyze
 * Main endpoint to analyze conversations
 * Accepts: text (chat), image file, gender, personality
 */
app.post('/analyze', upload.single('image'), async (req, res) => {
  console.log('\n[/analyze] Nueva solicitud recibida');
  
  try {
    let chatText = req.body.text || '';
    const gender = req.body.gender || 'mujer';
    const personality = req.body.personality || 'Canchero';

    console.log('[/analyze] Género:', gender);
    console.log('[/analyze] Personalidad:', personality);
    console.log('[/analyze] Texto recibido:', chatText ? 'Sí' : 'No');
    console.log('[/analyze] Imagen recibida:', req.file ? 'Sí' : 'No');

    // If image was uploaded, extract text using OCR
    if (req.file) {
      console.log('[/analyze] Procesando imagen con OCR...');
      const extractedText = await extractTextFromImage(req.file.buffer);
      
      // Combine with any existing text
      if (chatText) {
        chatText = chatText + '\n\n--- Texto extraído de imagen ---\n' + extractedText;
      } else {
        chatText = extractedText;
      }
      
      // Image buffer is automatically garbage collected (not saved to disk)
      console.log('[/analyze] Imagen procesada y eliminada de memoria');
    }

    // Validate we have text to analyze
    if (!chatText || chatText.trim().length < 10) {
      return res.status(400).json({
        success: false,
        error: 'Por favor proporciona una conversación para analizar (mínimo 10 caracteres)'
      });
    }

    // Call AkioIA API
    console.log('[/analyze] Llamando a AkioIA API...');
    const aiResponse = await callAkioIA(chatText, gender, personality);

    // Parse the response
    const analysis = parseAnalysisResponse(aiResponse.response || '');

    // Send response
    res.json({
      success: true,
      analysis: analysis,
      modelo: aiResponse.modelo_usado || 'Unknown',
      sessionId: aiResponse.id
    });

  } catch (error) {
    console.error('[/analyze] Error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message || 'Error interno del servidor'
    });
  }
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('[Error]', error.message);
  
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'La imagen es demasiado grande. Máximo 10MB.'
      });
    }
  }
  
  res.status(500).json({
    success: false,
    error: error.message || 'Error interno del servidor'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════════╗
║                    WingmanAI Server                   ║
╠═══════════════════════════════════════════════════════╣
║  Server running at: http://localhost:${PORT}             ║
║  API Endpoint: POST /analyze                          ║
║  Health Check: GET /health                            ║
╚═══════════════════════════════════════════════════════╝
  `);
});

module.exports = app;
