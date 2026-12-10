import { Router } from 'express';
import { CmrScanError, recognizeCmrPhoto } from '../services/cmr.service.js';

// POST /api/cmr-scan { photo: "data:image/jpeg;base64,..." } -> what Gemini read on the CMR.
const router = Router();

router.post('/', async (req, res) => {
  try {
    return res.json(await recognizeCmrPhoto(req.body?.photo));
  } catch (error) {
    const status = error instanceof CmrScanError ? error.status : 500;
    return res.status(status).json({ error: error instanceof Error ? error.message : 'CMR recognition failed' });
  }
});

export default router;
