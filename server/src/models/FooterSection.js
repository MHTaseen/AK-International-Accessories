import mongoose from 'mongoose';

export const ALLOWED_FOOTER_KEYS = [
  'contact',
  'location',
  'quick-links',
  'customer-service',
  'privacy-policy',
];

const footerSectionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      enum: ALLOWED_FOOTER_KEYS,
    },
    order: {
      type: Number,
      required: true,
      min: 0,
      max: 10,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 50,
    },
    items: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const FooterSection = mongoose.model('FooterSection', footerSectionSchema);
