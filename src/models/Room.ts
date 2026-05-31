import { Schema, model, Document } from 'mongoose'

export interface IRoom extends Document {
  name: string
  language: string
  createdAt: Date
  lastActiveAt: Date
}

const roomSchema = new Schema<IRoom>({
  name: { type: String, required: true },
  language: { type: String, default: 'javascript' },
  createdAt: { type: Date, default: Date.now },
  lastActiveAt: { type: Date, default: Date.now },
})

export default model<IRoom>('Room', roomSchema)
