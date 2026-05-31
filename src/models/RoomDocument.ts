import { Schema, model, Document } from 'mongoose'

export interface IRoomDocument extends Document {
  roomId: string
  yState: Buffer       // Yjs encoded state (binary snapshot)
  version: number
  updatedAt: Date
}

const roomDocumentSchema = new Schema<IRoomDocument>({
  roomId: { type: String, required: true, unique: true, index: true },
  yState: { type: Buffer },
  version: { type: Number, default: 0 },
  updatedAt: { type: Date, default: Date.now },
})

export default model<IRoomDocument>('RoomDocument', roomDocumentSchema)
