// MongoDB/Mongoose models index
// Replaces Sequelize models and associations

const User = require('./User');
const Agent = require('./Agent');
const AgentStaff = require('./AgentStaff');
const Student = require('./Student');
const University = require('./University');
const Course = require('./Course');
const Application = require('./Application');
const CommissionRule = require('./CommissionRule');
const Counsellor = require('./Counsellor');
const Commission = require('./Commission');
const CommissionDocument = require('./CommissionDocument');
const Payout = require('./Payout');
const AuditLog = require('./AuditLog');
const Setting = require('./Setting');
const Counter = require('./Counter');
const CountryDetail = require('./CountryDetail');
const EmailVerification = require('./EmailVerification');
const Brochure = require('./Brochure');
const BrochureCountry = require('./BrochureCountry');
const BrochureType = require('./BrochureType');
const BrochureCategory = require('./BrochureCategory');
const UniversityProgram = require('./UniversityProgram');
const AgentUniversityAssignment = require('./AgentUniversityAssignment'); // Added based on Code Edit
const MailSignature = require('./MailSignature');
const EduProgram = require('./EduProgram');
const Stage = require('./Stage');
const SubStage = require('./SubStage');
const ApplicationDepartment = require('./ApplicationDepartment');
const AgentSource = require('./AgentSource');
const CustomUniversity = require('./CustomUniversity');
const CustomCourseCategory = require('./CustomCourseCategory');
const CustomCourseSpecialization = require('./CustomCourseSpecialization');
const CustomProgram = require('./CustomProgram');
const CommissionPayout = require('./CommissionPayout');
const Leaflet = require('./Leaflet');
const LeafletType = require('./LeafletType');
const EmailSchedule = require('./EmailSchedule');
const EmailHistory = require('./EmailHistory');
const Term = require('./Term');
const MailTemplate = require('./MailTemplate');
const DocumentTemplate = require('./DocumentTemplate');
const AuthorizationLetter = require('./AuthorizationLetter');
const BulkAgentEmailJob = require('./BulkAgentEmailJob');
const Event = require('./Event');
const AdmissionLetter = require('./AdmissionLetter');
const SubAgentAuthorizationLetter = require('./SubAgentAuthorizationLetter');
const CRequest = require('./CRequest');
const CRequestStage = require('./CRequestStage');
const Notification = require('./Notification');
const FeeUniversity = require('./FeeUniversity');
const FeeStructure = require('./FeeStructure');
const FeeDocument = require('./FeeDocument');
const FeeMedia = require('./FeeMedia');


// No need to define associations in Mongoose
// Relationships are handled via refs and populate()

module.exports = {
  User,
  Agent,
  AgentStaff,
  Student,
  University,
  CountryDetail,
  Course,
  AuditLog,
  Application,
  EmailVerification,
  Setting,
  Counter,
  Brochure,
  BrochureCountry,
  BrochureType,
  BrochureCategory,
  UniversityProgram,
  AgentUniversityAssignment,
  MailSignature,
  EduProgram,
  Commission,
  CommissionDocument,
  CommissionRule,
  Counsellor,
  Payout,
  Stage,
  SubStage,
  ApplicationDepartment,
  AgentSource,
  CustomUniversity, 
  CustomCourseCategory,
  CustomCourseSpecialization,
  CustomProgram,
  CommissionPayout,
  Leaflet,
  LeafletType,
  EmailSchedule,
  EmailHistory,
  Term,
  MailTemplate,
  DocumentTemplate,
  AuthorizationLetter,
  BulkAgentEmailJob,
  Event,
  AdmissionLetter,
  SubAgentAuthorizationLetter,
  CRequest,
  CRequestStage,
  Notification,
  FeeUniversity,
  FeeStructure,
  FeeDocument,
  FeeMedia
};
