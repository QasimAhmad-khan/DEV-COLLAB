import { Schema, model, Document } from 'mongoose'

export interface IReview extends Document {
  roomId: string
  span: string
  llmModel: string
  result: object
  ts: Date
}

const reviewSchema = new Schema<IReview>({
  roomId: { type: String, required: true, index: true },
  span: { type: String, required: true },
  llmModel: { type: String, required: true },
  result: { type: Schema.Types.Mixed, required: true },
  ts: { type: Date, default: Date.now },
})

export default model<IReview>('Review', reviewSchema)
