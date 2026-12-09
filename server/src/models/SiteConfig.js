import mongoose from 'mongoose';

export const DEFAULT_SECTION_ORDER = [
  'showcase',
  'image-train',
  'features',
  'categories',
];

const imageTrainItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    imageUrl: { type: String, required: true, maxlength: 300 },
    productId: { type: String, default: '' },
    caption: { type: String, default: '', maxlength: 100 },
  },
  { _id: false }
);

const showcaseSlideSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    imageUrl: { type: String, required: true, maxlength: 300 },
    title: { type: String, default: '', maxlength: 80 },
    categoryId: { type: String, default: '' },
    productId: { type: String, default: '' },
  },
  { _id: false }
);

const showcaseSlotSchema = new mongoose.Schema(
  {
    slot: { type: Number, required: true, min: 0, max: 2 },
    slides: { type: [showcaseSlideSchema], default: [] },
    imageUrl: { type: String, default: '', maxlength: 300 },
    title: { type: String, default: '', maxlength: 80 },
    productId: { type: String, default: '' },
    categoryId: { type: String, default: '' },
  },
  { _id: false }
);

const siteConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'main',
    },
    homeSectionOrder: {
      type: [String],
      default: () => [...DEFAULT_SECTION_ORDER],
    },
    imageTrain: {
      type: [imageTrainItemSchema],
      default: [],
    },
    showcaseSlots: {
      type: [showcaseSlotSchema],
      default: () => [
        { slot: 0, slides: [], imageUrl: '', title: '', productId: '', categoryId: '' },
        { slot: 1, slides: [], imageUrl: '', title: '', productId: '', categoryId: '' },
        { slot: 2, slides: [], imageUrl: '', title: '', productId: '', categoryId: '' },
      ],
    },
    mapLocation: {
      type: String,
      default: 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500',
      maxlength: 1000,
    },
    whatsappNumber: {
      type: String,
      default: '',
      maxlength: 25,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const SiteConfig = mongoose.model('SiteConfig', siteConfigSchema);
