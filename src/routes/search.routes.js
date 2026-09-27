import { Router } from 'express';
import { searchRateLimit } from '../middleware/searchRateLimit.js';
import { searchCatalog } from '../controllers/search.controller.js';

const router = Router();

router.get('/', searchRateLimit, searchCatalog);

export default router;
