import mongoose from 'mongoose';

const customFieldSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    value: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
  },
  { _id: false }
);

const mediaAttachmentSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    mimeType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    kind: {
      type: String,
      enum: ['image', 'video', 'pdf', 'file'],
      default: 'file',
    },
    size: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    categoryId: {
      type: String,
      required: true,
      index: true,
    },
    fields: {
      type: [customFieldSchema],
      default: [],
    },
    media: {
      type: [mediaAttachmentSchema],
      default: [],
    },
    showOnHome: {
      type: Boolean,
      default: true,
    },
    hidden: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

productSchema.index({ categoryId: 1, createdAt: -1 });
productSchema.index({ hidden: 1, showOnHome: 1 });

export const Product = mongoose.model('Product', productSchema);
