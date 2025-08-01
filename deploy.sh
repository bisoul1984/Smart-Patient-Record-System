#!/bin/bash

# Smart Patient Record System (SPRS) Deployment Script
# This script deploys the entire SPRS infrastructure and application

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
PROJECT_NAME="sprs"
ENVIRONMENT="dev"
REGION="us-east-1"
DOMAIN_NAME="sprs.local"

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to check prerequisites
check_prerequisites() {
    print_status "Checking prerequisites..."
    
    # Check if AWS CLI is installed
    if ! command -v aws &> /dev/null; then
        print_error "AWS CLI is not installed. Please install it first."
        exit 1
    fi
    
    # Check if Node.js is installed
    if ! command -v node &> /dev/null; then
        print_error "Node.js is not installed. Please install it first."
        exit 1
    fi
    
    # Check if CDK is installed
    if ! command -v cdk &> /dev/null; then
        print_warning "AWS CDK is not installed. Installing it now..."
        npm install -g aws-cdk
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        print_error "AWS credentials are not configured. Please run 'aws configure' first."
        exit 1
    fi
    
    print_success "Prerequisites check completed"
}

# Function to install dependencies
install_dependencies() {
    print_status "Installing dependencies..."
    
    # Install infrastructure dependencies
    cd infrastructure
    npm install
    cd ..
    
    # Install backend dependencies
    cd backend
    npm install
    cd ..
    
    # Install frontend dependencies
    cd frontend
    npm install
    cd ..
    
    print_success "Dependencies installed successfully"
}

# Function to build the application
build_application() {
    print_status "Building the application..."
    
    # Build backend
    cd backend
    npm run build
    cd ..
    
    # Build frontend
    cd frontend
    npm run build
    cd ..
    
    print_success "Application built successfully"
}

# Function to deploy infrastructure
deploy_infrastructure() {
    print_status "Deploying infrastructure..."
    
    cd infrastructure
    
    # Bootstrap CDK (if needed)
    if ! aws cloudformation describe-stacks --stack-name CDKToolkit &> /dev/null; then
        print_status "Bootstrapping CDK..."
        cdk bootstrap
    fi
    
    # Deploy all stacks
    print_status "Deploying CDK stacks..."
    cdk deploy --all --require-approval never
    
    cd ..
    
    print_success "Infrastructure deployed successfully"
}

# Function to deploy backend
deploy_backend() {
    print_status "Deploying backend services..."
    
    cd backend
    
    # Deploy Lambda functions
    npm run deploy
    
    cd ..
    
    print_success "Backend services deployed successfully"
}

# Function to deploy frontend
deploy_frontend() {
    print_status "Deploying frontend..."
    
    cd frontend
    
    # Build for production
    npm run build
    
    # Deploy to S3 (this will be handled by CDK)
    cd ..
    
    print_success "Frontend deployed successfully"
}

# Function to run tests
run_tests() {
    print_status "Running tests..."
    
    # Run backend tests
    cd backend
    npm test -- --passWithNoTests
    cd ..
    
    # Run frontend tests
    cd frontend
    npm test -- --passWithNoTests --watchAll=false
    cd ..
    
    print_success "Tests completed successfully"
}

# Function to display deployment information
display_deployment_info() {
    print_status "Deployment completed successfully!"
    echo ""
    echo "=== SPRS Deployment Information ==="
    echo "Project: $PROJECT_NAME"
    echo "Environment: $ENVIRONMENT"
    echo "Region: $REGION"
    echo ""
    echo "=== Access URLs ==="
    echo "Frontend: https://$(aws cloudformation describe-stacks --stack-name ${PROJECT_NAME}-${ENVIRONMENT}-storage --query 'Stacks[0].Outputs[?OutputKey==`CloudFrontDomainName`].OutputValue' --output text)"
    echo "API Gateway: $(aws cloudformation describe-stacks --stack-name ${PROJECT_NAME}-${ENVIRONMENT}-api --query 'Stacks[0].Outputs[?OutputKey==`ApiGatewayUrl`].OutputValue' --output text)"
    echo ""
    echo "=== Monitoring ==="
    echo "CloudWatch Dashboard: $(aws cloudformation describe-stacks --stack-name ${PROJECT_NAME}-${ENVIRONMENT}-monitoring --query 'Stacks[0].Outputs[?OutputKey==`DashboardUrl`].OutputValue' --output text)"
    echo ""
    echo "=== Next Steps ==="
    echo "1. Configure your domain name in the CloudFront distribution"
    echo "2. Set up SSL certificates for your domain"
    echo "3. Configure email notifications in SNS"
    echo "4. Set up monitoring alerts"
    echo "5. Train hospital staff on the system"
    echo ""
}

# Function to clean up (for development)
cleanup() {
    print_warning "This will destroy all resources. Are you sure? (y/N)"
    read -r response
    if [[ "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
        print_status "Cleaning up resources..."
        
        cd infrastructure
        cdk destroy --all --force
        cd ..
        
        print_success "Cleanup completed"
    else
        print_status "Cleanup cancelled"
    fi
}

# Main deployment function
main() {
    echo "=========================================="
    echo "Smart Patient Record System (SPRS)"
    echo "Deployment Script"
    echo "=========================================="
    echo ""
    
    # Check command line arguments
    case "${1:-deploy}" in
        "deploy")
            check_prerequisites
            install_dependencies
            build_application
            deploy_infrastructure
            deploy_backend
            deploy_frontend
            display_deployment_info
            ;;
        "infrastructure")
            check_prerequisites
            install_dependencies
            deploy_infrastructure
            ;;
        "backend")
            install_dependencies
            build_application
            deploy_backend
            ;;
        "frontend")
            install_dependencies
            build_application
            deploy_frontend
            ;;
        "test")
            install_dependencies
            run_tests
            ;;
        "cleanup")
            cleanup
            ;;
        "help"|"-h"|"--help")
            echo "Usage: $0 [command]"
            echo ""
            echo "Commands:"
            echo "  deploy         Deploy the entire application (default)"
            echo "  infrastructure Deploy only infrastructure"
            echo "  backend        Deploy only backend services"
            echo "  frontend       Deploy only frontend"
            echo "  test           Run tests"
            echo "  cleanup        Destroy all resources"
            echo "  help           Show this help message"
            ;;
        *)
            print_error "Unknown command: $1"
            echo "Use '$0 help' for usage information"
            exit 1
            ;;
    esac
}

# Run main function with all arguments
main "$@"