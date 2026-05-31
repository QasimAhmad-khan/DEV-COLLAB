import { Schema, model, Document } from 'mongoose'

export interface IUser extends Document {
  displayName: string
  color: string
  createdAt: Date
}

const userSchema = new Schema<IUser>({
  displayName: { type: String, required: true },
  color: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
})

export default model<IUser>('User', userSchema)
