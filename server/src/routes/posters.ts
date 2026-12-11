import { Router, Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest, authenticate } from '../middleware/auth';
import Poster, { serializePoster } from '../models/Poster';

const router = Router();

router.use(authenticate);

function extractPosterPayload(body: Record<string, any>) {
  const payload: Record<string, any> = {};
  if (typeof body.prompt === 'string') payload.prompt = body.prompt;
  if (typeof body.template_id === 'string') payload.template_id = body.template_id;
  if (body.generated_content && typeof body.generated_content === 'object') {
    payload.generated_content = body.generated_content;
  }
  if (body.poster_config && typeof body.poster_config === 'object') {
    payload.poster_config = body.poster_config;
  }
  if (typeof body.image_url === 'string' || body.image_url === null) {
    payload.image_url = body.image_url;
  }
  if (typeof body.brandKitId === 'string' && mongoose.Types.ObjectId.isValid(body.brandKitId)) {
    payload.brandKitId = body.brandKitId;
  }
  return payload;
}

// List user's posters
router.get('/', async (req: AuthRequest, res: Response): Promise<any> => {
  try {
    const posters = await Poster.find({ userId: req.user!.id }).sort({ createdAt: -1 });
    res.json(posters.map(serializePoster));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Get single poster
router.get('/:id', async (req: AuthRequest, res: Response): Promise<any> => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Poster not found' });
  }
  try {
    const poster = await Poster.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!poster) return res.status(404).json({ error: 'Poster not found' });
    res.json(serializePoster(poster));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Create poster
router.post('/', async (req: AuthRequest, res: Response): Promise<any> => {
  try {
    const payload = extractPosterPayload(req.body || {});
    const newPoster = await Poster.create({
      ...payload,
      userId: req.user!.id,
    });
    res.status(201).json(serializePoster(newPoster));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Update poster
router.put('/:id', async (req: AuthRequest, res: Response): Promise<any> => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Poster not found' });
  }
  try {
    const payload = extractPosterPayload(req.body || {});
    const updatedPoster = await Poster.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.id },
      { $set: payload },
      { new: true }
    );
    if (!updatedPoster) return res.status(404).json({ error: 'Poster not found' });
    res.json(serializePoster(updatedPoster));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Delete poster
router.delete('/:id', async (req: AuthRequest, res: Response): Promise<any> => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Poster not found' });
  }
  try {
    const deleted = await Poster.findOneAndDelete({ _id: req.params.id, userId: req.user!.id });
    if (!deleted) return res.status(404).json({ error: 'Poster not found' });
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
