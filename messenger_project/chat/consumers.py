import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.contrib.auth.models import User
from django.utils import timezone
from .models import ChatRoom, Message

class ChatConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.room_id = self.scope['url_route']['kwargs']['room_id']
        self.room_group_name = f'chat_{self.room_id}'
        
        print(f"WebSocket пытается подключиться к комнате {self.room_id}")
        print(f"Пользователь: {self.scope['user']}")
        
        # Проверяем авторизацию
        if self.scope['user'].is_authenticated:
            print("Пользователь авторизован")
            
            # Добавляем в группу канала
            await self.channel_layer.group_add(
                self.room_group_name,
                self.channel_name
            )
            
            await self.accept()
            print("WebSocket подключение принято")
            
            # Отправляем историю сообщений
            await self.send_previous_messages()
        else:
            print("Пользователь не авторизован, закрываем соединение")
            await self.close()

    async def disconnect(self, close_code):
        print(f"WebSocket отключается с кодом: {close_code}")
        # Удаляем из группы
        await self.channel_layer.group_discard(
            self.room_group_name,
            self.channel_name
        )

    async def receive(self, text_data):
        print(f"Получено сообщение: {text_data}")
        text_data_json = json.loads(text_data)
        message = text_data_json['message']
        username = self.scope['user'].username
        
        # Сохраняем сообщение в базу
        saved_message = await self.save_message(message)
        
        # Отправляем всем участникам комнаты
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'chat_message',
                'message': message,
                'username': username,
                'timestamp': saved_message.timestamp.strftime('%H:%M'),
                'user_id': self.scope['user'].id
            }
        )

    async def chat_message(self, event):
        """Отправка сообщения клиенту"""
        print(f"Отправка сообщения клиенту: {event}")
        await self.send(text_data=json.dumps({
            'message': event['message'],
            'username': event['username'],
            'timestamp': event['timestamp'],
            'user_id': event['user_id']
        }))

    @database_sync_to_async
    def save_message(self, content):
        """Сохранение сообщения в БД"""
        try:
            room = ChatRoom.objects.get(id=self.room_id)
            message = Message.objects.create(
                room=room,
                user=self.scope['user'],
                content=content
            )
            print(f"Сообщение сохранено: {message.id}")
            return message
        except Exception as e:
            print(f"Ошибка при сохранении сообщения: {e}")
            raise

    async def send_previous_messages(self):
        """Отправка последних 50 сообщений при подключении"""
        messages = await self.get_previous_messages()
        if messages:
            await self.send(text_data=json.dumps({
                'type': 'history',
                'messages': messages
            }))

    @database_sync_to_async
    def get_previous_messages(self):
        """Получение истории сообщений"""
        try:
            messages = Message.objects.filter(
                room_id=self.room_id
            ).select_related('user').order_by('timestamp')[:50]
            
            return [{
                'message': msg.content,
                'username': msg.user.username,
                'timestamp': msg.timestamp.strftime('%H:%M'),
                'user_id': msg.user.id
            } for msg in messages]
        except Exception as e:
            print(f"Ошибка при получении истории: {e}")
            return []