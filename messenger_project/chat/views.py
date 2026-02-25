from django.shortcuts import render, redirect, get_object_or_404
from django.contrib.auth.decorators import login_required
from django.contrib.auth.models import User
from .models import ChatRoom, Message

@login_required
def chat_rooms(request):
    rooms = request.user.chat_rooms.all()
    return render(request, 'chat/index.html', {'rooms': rooms})

@login_required
def chat_room(request, room_id):
    room = get_object_or_404(ChatRoom, id=room_id)
    # Проверяем, имеет ли пользователь доступ к комнате
    if request.user not in room.participants.all():
        return redirect('chat_rooms')
    
    messages = room.messages.all().order_by('timestamp')[:50]  # последние 50 сообщений
    return render(request, 'chat/room.html', {
        'room': room,
        'messages': messages,
    })

@login_required
def create_room(request):
    if request.method == 'POST':
        name = request.POST.get('name', '')
        if not name:
            name = f"Чат {request.user.username}"
        
        room = ChatRoom.objects.create(name=name)
        room.participants.add(request.user)
        
        # Если указан другой пользователь, добавляем его
        other_user_id = request.POST.get('other_user')
        if other_user_id:
            try:
                other_user = User.objects.get(id=other_user_id)
                room.participants.add(other_user)
            except User.DoesNotExist:
                pass
        else:
            # Для теста добавляем первого попавшегося пользователя
            other_user = User.objects.exclude(id=request.user.id).first()
            if other_user:
                room.participants.add(other_user)
        
        return redirect('chat_room', room_id=room.id)
    
    # GET запрос - показываем форму создания чата
    users = User.objects.exclude(id=request.user.id)
    return render(request, 'chat/create_room.html', {'users': users})