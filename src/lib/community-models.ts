import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

// Club content models (announcements, queries, events, team, projects), edited in the admin panel.
const announcementSchema = new Schema({
  title: {type:String, required:true, trim:true, maxlength:120},
  message: {type:String, required:true, trim:true, maxlength:3000},
  published: {type:Boolean, default:false},
}, {timestamps:true, collection:"announcements"});
announcementSchema.index({published:1, createdAt:-1});

const querySchema = new Schema({
  userId:{type:Schema.Types.ObjectId, required:true},
  name:{type:String, required:true}, email:{type:String, required:true}, phone:{type:String, required:true},
  subject:{type:String, required:true, trim:true, maxlength:120},
  message:{type:String, required:true, trim:true, maxlength:2000},
  reply:{type:String, trim:true, maxlength:4000}, repliedAt:Date,
  // Each member has a few numbered slots (see MAX_LIVE_QUERIES); deleting a query frees its slot.
  slot:{type:Number, min:0},
}, {timestamps:true, collection:"member_queries"});
querySchema.index({userId:1, createdAt:-1});
querySchema.index({userId:1, slot:1}, {unique:true, partialFilterExpression:{slot:{$exists:true}}});

export const Announcement: Model<InferSchemaType<typeof announcementSchema>> =
  mongoose.models.Announcement ?? mongoose.model("Announcement", announcementSchema);
export const MemberQuery: Model<InferSchemaType<typeof querySchema>> =
  mongoose.models.MemberQuery ?? mongoose.model("MemberQuery", querySchema);


// Events and registrations. Registered teams are counted on the event so a
// capacity check and the registration write commit in the same transaction.
// Cloudinary delivery URLs (or a bundled /art/ image) for photos and posters.
export const imageUrl = /^(?:https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/\S+|\/art\/[a-z0-9-]+\.(?:png|jpe?g|webp))$/i;
// GitHub repository (or organisation) links, e.g. https://github.com/club/lena or …/lena/tree/main/rtl
export const githubUrl = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.\-\/#?=&%~]*)?$/;
// WhatsApp group invite links, e.g. https://chat.whatsapp.com/AbCdEf123, …/invite/AbCdEf123,
// or the newer share format …/AbCdEf123?mode=ems_copy_t.
export const whatsappInvite = /^https:\/\/chat\.whatsapp\.com\/(?:invite\/)?[A-Za-z0-9_-]+\/?(?:\?[A-Za-z0-9_.~%=&-]*)?$/;
export const eventSlug =/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const eventSchema = new Schema({
  slug:{type:String, required:true, trim:true, lowercase:true, maxlength:80, match:eventSlug},
  name:{type:String, required:true, trim:true, maxlength:120},
  summary:{type:String, required:true, trim:true, maxlength:240},
  description:{type:String, trim:true, maxlength:5000},
  startsAt:Date,
  venue:{type:String, trim:true, maxlength:120},
  capacity:{type:Number, min:1},
  // Team size counts the leader: min 1, max 1 is a solo event.
  minTeam:{type:Number, min:1, max:20, default:1},
  maxTeam:{type:Number, min:1, max:20, default:1},
  // Shown after a successful registration and in the confirmation email.
  whatsappLink:{type:String, trim:true, maxlength:300, match:whatsappInvite},
  registeredCount:{type:Number, min:0, default:0},
  registrationStatus:{type:String, enum:["planned","open","closed"], default:"planned"},
  published:{type:Boolean, default:false},
  // Poster or photo (Cloudinary URL); events without one show a dot-matrix placeholder.
  image:{type:String, trim:true, maxlength:500, match:imageUrl},
  // The event shown in the home page's "Featured event" slot. At most one event has this set.
  featured:{type:Boolean, default:false},
}, {timestamps:true, collection:"events"});
eventSchema.index({slug:1}, {unique:true});
eventSchema.index({published:1, startsAt:1});

const registrationSchema = new Schema({
  event:{type:Schema.Types.ObjectId, ref:"ClubEvent", required:true},
  user:{type:Schema.Types.ObjectId, required:true},
  name:{type:String, required:true}, email:{type:String, required:true}, phone:{type:String, required:true},
  status:{type:String, enum:["registered","cancelled"], default:"registered"},
  // Team ID (EC26-T0007) and the leader's Participant ID, which is their User ID.
  teamCode:{type:String, maxlength:20},
  participantId:{type:String, maxlength:20},
  // The leader's profile at the time of registering.
  college:{type:String, trim:true, maxlength:160},
  department:{type:String, trim:true, maxlength:120},
  year:{type:String, trim:true, maxlength:40},
  teamName:{type:String, trim:true, maxlength:80},
  // Teammates entered by the leader, each with their own Participant ID.
  members:{type:[new Schema({
    participantId:{type:String, required:true, maxlength:20},
    name:{type:String, required:true, trim:true, maxlength:120},
    email:{type:String, required:true, trim:true, lowercase:true, maxlength:254},
    phone:{type:String, required:true, maxlength:16},
    college:{type:String, required:true, trim:true, maxlength:160},
    department:{type:String, required:true, trim:true, maxlength:120},
    year:{type:String, required:true, maxlength:40},
  }, {_id:false})], default:undefined},
  // Every participant's email (leader and teammates, lowercase). A unique index on (event, email) means
  // one person can only be in one active team per event, even when two teams submit at the same moment.
  participantEmails:{type:[String], default:undefined},
  // The event's WhatsApp group when this team registered. Teams keep it when an admin later switches the
  // event to a new group (for example when the first group is full). Missing on older registrations,
  // which then show the event's current link.
  whatsappLink:{type:String, trim:true, maxlength:300, match:whatsappInvite},
  // Registrations made before team IDs existed: { college, year, teamName, teammates: [{ name, email }] }.
  details:{type:Schema.Types.Mixed},
  registeredAt:{type:Date, default:Date.now},
  cancelledAt:Date,
}, {timestamps:true, collection:"event_registrations"});
registrationSchema.index({event:1, user:1}, {unique:true});
registrationSchema.index({teamCode:1}, {unique:true, sparse:true});
registrationSchema.index(
  {event:1, participantEmails:1},
  {unique:true, name:"one_team_per_person", partialFilterExpression:{status:"registered", participantEmails:{$exists:true}}},
);
registrationSchema.index({user:1, registeredAt:-1});
registrationSchema.index({event:1, status:1, registeredAt:1});

export const ClubEvent: Model<InferSchemaType<typeof eventSchema>> =
  mongoose.models.ClubEvent ?? mongoose.model("ClubEvent", eventSchema);
export const EventRegistration: Model<InferSchemaType<typeof registrationSchema>> =
  mongoose.models.EventRegistration ?? mongoose.model("EventRegistration", registrationSchema);

// Team and projects are edited in the admin panel.
const teamSchema = new Schema({
  name:{type:String, required:true, trim:true, maxlength:80},
  role:{type:String, required:true, trim:true, maxlength:80},
  bio:{type:String, trim:true, maxlength:300},
  image:{type:String, trim:true, maxlength:500, match:imageUrl},
  tenure:{type:String, trim:true, maxlength:20},
  order:{type:Number, default:0},
  published:{type:Boolean, default:true},
}, {timestamps:true, collection:"team_members"});
teamSchema.index({published:1, order:1});

const projectSchema = new Schema({
  slug:{type:String, required:true, trim:true, lowercase:true, maxlength:80, match:eventSlug},
  title:{type:String, required:true, trim:true, maxlength:120},
  category:{type:String, trim:true, maxlength:60},
  description:{type:String, required:true, trim:true, maxlength:300},
  detail:{type:String, trim:true, maxlength:5000},
  hardware:{type:String, trim:true, maxlength:300},
  stage:{type:String, trim:true, maxlength:60},
  github:{type:String, trim:true, maxlength:300, match:githubUrl},
  image:{type:String, trim:true, maxlength:500, match:imageUrl},
  order:{type:Number, default:0},
  published:{type:Boolean, default:true},
}, {timestamps:true, collection:"projects"});
projectSchema.index({slug:1}, {unique:true});
projectSchema.index({published:1, order:1});

export const TeamMember: Model<InferSchemaType<typeof teamSchema>> =
  mongoose.models.TeamMember ?? mongoose.model("TeamMember", teamSchema);
export const Project: Model<InferSchemaType<typeof projectSchema>> =
  mongoose.models.Project ?? mongoose.model("Project", projectSchema);

// Page-level settings edited in the admin panel, one document per page (e.g. _id "team").
const settingsSchema = new Schema({
  _id:{type:String, required:true},
  groupPhoto:{type:String, trim:true, maxlength:500, match:imageUrl},
  groupCaption:{type:String, trim:true, maxlength:120},
}, {timestamps:true, collection:"site_settings"});
export const SiteSettings: Model<InferSchemaType<typeof settingsSchema>> =
  mongoose.models.SiteSettings ?? mongoose.model("SiteSettings", settingsSchema);
