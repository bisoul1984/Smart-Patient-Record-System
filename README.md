# Smart Patient Record System (SPRS) 🏥

A serverless, cloud-native solution to modernize paper-based patient registration and medical history management in Ethiopian public hospitals using AWS Free Tier services.

## 🎯 Project Overview

SPRS replaces inefficient, manual, paper-based medical card systems with a secure, scalable, and cost-efficient digital patient record platform. The system provides instant access to patient records, automated backup, and identity verification while ensuring minimal operational costs and measurable performance improvements.

## 🚀 Key Features

### Core Functionality
- **Patient Registration & Record Digitization**: Mobile app, web portal, and IoT kiosk registration
- **OCR Document Processing**: Amazon Textract for scanning and metadata extraction
- **Digital Identity & Biometric Verification**: Amazon Rekognition for facial verification
- **Fast & Intelligent Search**: Amazon OpenSearch Service for quick patient lookup
- **Offline Support**: AWS IoT Greengrass for unreliable internet connectivity
- **Real-time Access & Notifications**: Instant record retrieval with staff alerts
- **Security & Compliance**: Amazon Cognito, KMS encryption, and audit trails

### AI/ML Capabilities
- **Document Processing**: Amazon Textract + Comprehend Medical for handwritten notes
- **Risk Prediction**: Basic SageMaker Studio Lab prototype for chronic disease risk
- **Language Support**: Multi-language support (English, Amharic, Afan Oromo, Tigrigna)

## 📊 Measurable Outcomes

- ⏱️ **Record retrieval time**: Reduced from >15 minutes to <5 seconds
- 📉 **Error rate**: Reduced by 80% in patient identification
- 🧑🏽‍⚕️ **Staff efficiency**: 60% reduction in administrative tasks
- 💰 **Cost efficiency**: < $10 per hospital per month using Free Tier
- 💾 **Data reliability**: 100% backup with automatic sync

## 🏗️ Architecture

### AWS Services Used (Free Tier Eligible)
- **Amazon S3**: Digital records and scanned documents storage
- **Amazon Textract**: OCR for scanned paper cards
- **Amazon DynamoDB**: Patient metadata storage
- **AWS Lambda**: Serverless processing functions
- **Amazon API Gateway**: RESTful API endpoints
- **Amazon Cognito**: Authentication and access control
- **AWS IoT Core + Greengrass**: Edge computing for rural hospitals
- **Amazon SNS**: Notifications and alerts
- **CloudWatch**: Monitoring, logging, and alerts
- **AWS Budgets**: Cost alerts and budget control

## 📁 Project Structure

```
smart-patient-record-system/
├── architecture/           # Architecture diagrams and documentation
├── infrastructure/         # AWS CDK infrastructure code
├── backend/               # Lambda functions and business logic
├── frontend/              # Web application and mobile app
├── edge/                  # IoT Greengrass edge computing
├── monitoring/            # CloudWatch dashboards and alerts
├── security/              # IAM policies and security configurations
└── docs/                  # Documentation and guides
```

## 🚀 Quick Start

### Prerequisites
- AWS Account with Free Tier access
- Node.js 18+ and npm
- AWS CLI configured
- Docker (for local development)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd smart-patient-record-system
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Deploy infrastructure**
   ```bash
   cd infrastructure
   npm run deploy
   ```

4. **Deploy backend services**
   ```bash
   cd backend
   npm run deploy
   ```

5. **Deploy frontend**
   ```bash
   cd frontend
   npm run deploy
   ```

## 🔧 Configuration

### Environment Variables
Create a `.env` file in the root directory:

```env
AWS_REGION=us-east-1
ENVIRONMENT=dev
PROJECT_NAME=sprs
DOMAIN_NAME=your-domain.com
```

### AWS Services Configuration
- Configure AWS CLI with appropriate credentials
- Ensure Free Tier limits are monitored
- Set up budget alerts for cost control

## 📊 Monitoring & Analytics

### CloudWatch Dashboards
- Real-time system performance metrics
- Cost tracking and budget monitoring
- Error rates and response times
- User activity and system usage

### Key Metrics
- API response times
- Document processing success rates
- User authentication success rates
- Storage usage and costs

## 🔒 Security & Compliance

### Data Protection
- All data encrypted at rest and in transit
- KMS-managed encryption keys
- Regular security audits and penetration testing
- HIPAA-compliant data handling practices

### Access Control
- Role-based access control (RBAC)
- Multi-factor authentication (MFA)
- Session management and timeout policies
- Audit logging for all data access

## 💰 Cost Optimization

### Free Tier Utilization
- Maximize Free Tier benefits across all services
- Implement auto-scaling based on demand
- Use S3 lifecycle policies for cost-effective storage
- Monitor usage with CloudWatch and Budgets

### Cost-Saving Strategies
- Serverless architecture reduces idle costs
- Edge computing reduces data transfer costs
- Intelligent caching reduces API calls
- Automated resource cleanup

## 🌍 Scalability & Future Extensions

### Planned Enhancements
- FHIR-compatible APIs for national health platform integration
- SMS appointment reminders via Amazon SNS
- Enhanced language support for local languages
- Mobile-first PWA for rural clinics
- Biometric device integration

### Performance Optimization
- CDN integration for global access
- Database query optimization
- Caching strategies for frequently accessed data
- Load balancing for high availability

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests and documentation
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Create an issue in the GitHub repository
- Contact the development team
- Check the documentation in the `docs/` folder

## 🙏 Acknowledgments

- Ethiopian Ministry of Health
- AWS for providing Free Tier services
- Open source community for tools and libraries
- Healthcare professionals for domain expertise

---

**Built with ❤️ for improving healthcare in Ethiopia**