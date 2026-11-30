import mongoose from 'mongoose';

const cartEventSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, index: true },
    productTitle: { type: String, required: true, maxlength: 140 },
    categoryName: { type: String, default: '', maxlength: 80 },
    userId: { type: String, default: null },
    customerName: { type: String, required: true, maxlength: 80 },
    customerEmail: { type: String, default: '', maxlength: 120 },
    customerPhone: { type: String, required: true, maxlength: 25 },
    customerAddress: { type: String, default: '', maxlength: 250 },
    status: {
      type: String,
      enum: ['new', 'contacted'],
      default: 'new',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

cartEventSchema.index({ createdAt: -1 });

export const CartEvent = mongoose.model('CartEvent', cartEventSchema);
