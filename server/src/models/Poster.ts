import mongoose, { Schema, Document, Types } from 'mongoose';

export interface IPoster extends Document {
  userId: Types.ObjectId;
  prompt: string;
  template_id: string;
  generated_content: Record<string, any>;
  poster_config: Record<string, any>;
  image_url?: string | null;
  brandKitId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PosterSchema: Schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    prompt: { type: String, default: '' },
    template_id: { type: String, default: 'dynamic-ai' },
    generated_content: { type: Schema.Types.Mixed, default: {} },
    poster_config: { type: Schema.Types.Mixed, default: {} },
    image_url: { type: String, default: null },
    brandKitId: { type: Schema.Types.ObjectId, ref: 'BrandKit' },
  },
  { timestamps: true }
);

export function serializePoster(poster: IPoster) {
  return {
    id: poster._id.toString(),
    user_id: poster.userId.toString(),
    prompt: poster.prompt || '',
    template_id: poster.template_id || 'dynamic-ai',
    generated_content: poster.generated_content || {},
    poster_config: poster.poster_config || {},
    image_url: poster.image_url ?? poster.poster_config?.thumbnail ?? null,
    created_at: poster.createdAt,
    updated_at: poster.updatedAt,
  };
}

export default mongoose.model<IPoster>('Poster', PosterSchema);
