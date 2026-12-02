import json
from rest_framework import serializers
from django.contrib.auth.models import User
from .models import AppraisalReport, ContactMessage

class AppraisalReportSerializer(serializers.ModelSerializer):
    """
    Serializer for the AppraisalReport model.
    """
    class Meta:
        model = AppraisalReport
        fields = ['id', 'user_name', 'file_name', 'report_data', 'validation_log', 'created_at', 'status']
        read_only_fields = ['id', 'created_at']

class AppraisalReportListSerializer(serializers.ModelSerializer):
    """
    Serializer for listing AppraisalReports with reduced data payload.
    """
    report_data = serializers.SerializerMethodField()

    class Meta:
        model = AppraisalReport
        fields = ['id', 'user_name', 'file_name', 'report_data', 'created_at', 'status']
        read_only_fields = ['id', 'created_at']

    def get_report_data(self, obj):
        rep_data = obj.report_data
        if isinstance(rep_data, str):
            try:
                rep_data = json.loads(rep_data)
            except (ValueError, TypeError):
                return {}
        if isinstance(rep_data, dict):
            return {'totalTimeTaken': rep_data.get('totalTimeTaken') or 'N/A'}
        return {}

class ContactMessageSerializer(serializers.ModelSerializer):
    """
    Serializer for ContactMessage model.
    """
    sendCopy = serializers.BooleanField(source='send_copy', required=False)

    class Meta:
        model = ContactMessage
        fields = ['id', 'name', 'email', 'subject', 'message', 'sendCopy', 'created_at']
        read_only_fields = ['id', 'created_at']

class RegisterSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('username', 'email', 'password')
        extra_kwargs = {'password': {'write_only': True}}

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data['email'],
            password=validated_data['password'],
            is_active=True
        )
        return user