package protocol

import (
	"context"
	"reflect"
	"testing"
)

func TestMassAIVideoBuildsUnifiedMediaRequestAndPolls(t *testing.T) {
	adapter := officialPackageAdapter(t, "massai-media.yingce-plugin", "massai-video")
	request := GenerationRequest{
		Model: "grok-imagine-video-1.5-preview", Prompt: "镜头缓缓推进", Duration: 10, AspectRatio: "9:16", Resolution: "1080p", GenerateAudio: true,
		Images: []MediaReference{
			{URL: "https://cdn.example/first.png", Role: "first_frame", Order: 0},
			{URL: "https://cdn.example/last.png", Role: "last_frame", Order: 1},
			{URL: "https://cdn.example/ref.png", Role: "reference_image", Order: 2},
		},
		Videos: []MediaReference{{URL: "https://cdn.example/ref.mp4", Role: "reference_video"}},
		Audios: []MediaReference{{URL: "https://cdn.example/ref.mp3", Role: "reference_audio"}},
	}
	create, err := adapter.BuildCreate(context.Background(), RequestContext{Request: request})
	if err != nil {
		t.Fatal(err)
	}
	if create.Method != "POST" || create.Path != "/v1/media/generate" || create.Auth.Type != "bearer" {
		t.Fatalf("create = %#v", create)
	}
	body := manifestTestBody(t, create)
	if body["model"] != request.Model || body["prompt"] != request.Prompt {
		t.Fatalf("body = %#v", body)
	}
	params, ok := body["params"].(map[string]any)
	if !ok {
		t.Fatalf("params = %#v", body["params"])
	}
	if params["duration"] != float64(10) || params["seconds"] != float64(10) || params["aspect_ratio"] != "9:16" || params["ratio"] != "9:16" || params["resolution"] != "1080p" || params["generate_audio"] != true {
		t.Fatalf("params = %#v", params)
	}
	if params["first_frame_url"] != "https://cdn.example/first.png" || params["last_frame_url"] != "https://cdn.example/last.png" {
		t.Fatalf("frame params = %#v", params)
	}
	if !reflect.DeepEqual(params["image_urls"], []any{"https://cdn.example/first.png", "https://cdn.example/last.png", "https://cdn.example/ref.png"}) {
		t.Fatalf("image_urls = %#v", params["image_urls"])
	}
	if !reflect.DeepEqual(params["reference_image_urls"], []any{"https://cdn.example/ref.png"}) || !reflect.DeepEqual(params["video_urls"], []any{"https://cdn.example/ref.mp4"}) || !reflect.DeepEqual(params["audio_urls"], []any{"https://cdn.example/ref.mp3"}) {
		t.Fatalf("reference params = %#v", params)
	}

	created, err := adapter.ParseCreate(context.Background(), []byte(`{"task_id":"massai-task-1","state":"pending","is_final":false}`))
	if err != nil || created.TaskID != "massai-task-1" || created.Status != StatusPending {
		t.Fatalf("created = %#v err=%v", created, err)
	}
	poll, err := adapter.BuildPoll(context.Background(), PollContext{TaskID: created.TaskID})
	if err != nil || poll.Method != "GET" || poll.Path != "/v1/media/status" || !reflect.DeepEqual(poll.Query, map[string][]string{"task_id": {"massai-task-1"}}) {
		t.Fatalf("poll = %#v err=%v", poll, err)
	}
	running, err := adapter.ParsePoll(context.Background(), PollContext{TaskID: created.TaskID}, []byte(`{"task_id":"massai-task-1","state":"running","is_final":false}`))
	if err != nil || running.Status != StatusProcessing {
		t.Fatalf("running = %#v err=%v", running, err)
	}
	done, err := adapter.ParsePoll(context.Background(), PollContext{TaskID: created.TaskID}, []byte(`{"task_id":"massai-task-1","state":"success","is_final":true,"result_url":"https://cdn.example/out.mp4"}`))
	if err != nil || done.Status != StatusSucceeded || done.Result == nil || len(done.Result.Videos) != 1 || done.Result.Videos[0].URL != "https://cdn.example/out.mp4" || !done.Result.Videos[0].Ephemeral {
		t.Fatalf("done = %#v err=%v", done, err)
	}
	nested, err := adapter.ParsePoll(context.Background(), PollContext{TaskID: created.TaskID}, []byte(`{"data":{"task_id":"massai-task-1","state":"success","is_final":true,"output":{"url":"https://cdn.example/nested.mp4"}}}`))
	if err != nil || nested.Status != StatusSucceeded || nested.Result == nil || len(nested.Result.Videos) != 1 || nested.Result.Videos[0].URL != "https://cdn.example/nested.mp4" {
		t.Fatalf("nested = %#v err=%v", nested, err)
	}
	failed, err := adapter.ParsePoll(context.Background(), PollContext{TaskID: created.TaskID}, []byte(`{"task_id":"massai-task-1","state":"failed","is_final":true,"error":{"message":"余额不足"}}`))
	if err != nil || failed.Status != StatusFailed || failed.Message != "余额不足" {
		t.Fatalf("failed = %#v err=%v", failed, err)
	}
}

func TestMassAIAudioVoiceNamespacesAndDefaults(t *testing.T) {
	adapter := officialPackageAdapter(t, "massai-media.yingce-plugin", "massai-audio")
	cases := []struct {
		name  string
		model string
		extra map[string]any
		voice string
	}{
		{"doubao default", "doubao-seed-tts-3.0", map[string]any{"audioVoice": "alloy", "audioFormat": "mp3", "audioSpeed": "1.25"}, "zh_female_shuangkuaisisi_moon_bigtts"},
		{"doubao speaker", "doubao-tts-2.0", map[string]any{"audioVoice": "zh_male_yangguangqingnian_moon_bigtts"}, "zh_male_yangguangqingnian_moon_bigtts"},
		{"minimax default", "speech-2.8", map[string]any{"audioVoice": "alloy"}, "male-qn-qingse"},
		{"minimax cloned voice", "speech-2.8", map[string]any{"audioVoice": "cloned-voice-123"}, "cloned-voice-123"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			spec, err := adapter.BuildCreate(context.Background(), RequestContext{Request: GenerationRequest{Model: tc.model, Prompt: "你好，欢迎使用。", Extra: tc.extra}})
			if err != nil {
				t.Fatal(err)
			}
			if spec.Method != "POST" || spec.Path != "/v1/media/generate" {
				t.Fatalf("spec = %#v", spec)
			}
			body := manifestTestBody(t, spec)
			params, ok := body["params"].(map[string]any)
			if !ok || body["model"] != tc.model || body["prompt"] != "你好，欢迎使用。" {
				t.Fatalf("body = %#v", body)
			}
			if params["voice"] != tc.voice || params["speaker"] != tc.voice || params["voice_id"] != tc.voice {
				t.Fatalf("voice params = %#v", params)
			}
		})
	}

	created, err := adapter.ParseCreate(context.Background(), []byte(`{"task_id":"massai-tts-1","state":"running","is_final":false}`))
	if err != nil || created.TaskID != "massai-tts-1" || created.Status != StatusProcessing {
		t.Fatalf("created = %#v err=%v", created, err)
	}
	done, err := adapter.ParsePoll(context.Background(), PollContext{TaskID: created.TaskID}, []byte(`{"task_id":"massai-tts-1","state":"success","is_final":true,"audio_url":"https://cdn.example/out.mp3"}`))
	if err != nil || done.Status != StatusSucceeded || done.Result == nil || len(done.Result.Audios) != 1 || done.Result.Audios[0].URL != "https://cdn.example/out.mp3" {
		t.Fatalf("done = %#v err=%v", done, err)
	}
}
