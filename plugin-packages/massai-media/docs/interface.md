# MassAI 统一异步媒体接口

## 协议身份

- 插件 ID：`massai-media`；Provider ID：`massai-video`（能力 `video`）、`massai-audio`（能力 `audio`）。
- 默认 Base URL：`https://api.vv666.ai`（MassAI API 调用地址，与注册/广场站点地址不同）。
- 鉴权：`Authorization: Bearer <API Key>`，配置字段 `apiKey` 必填，为用户在 MassAI 平台获取的密钥。
- 创建：`POST /v1/media/generate`，body 固定 `{ model, prompt, params }`。
- 查询：`GET /v1/media/status?task_id={task_id}`，`is_final=true` 表示结束，`state` 取值 `pending` / `running` / `success` / `failed`。

## 配置字段

| 字段 | 类型 | 必填 | 含义 |
| --- | --- | --- | --- |
| `apiKey` | secret | 是 | MassAI API Key |

## 视频（massai-video）统一字段映射

| 统一字段 | 类型 | 必填 | 上游映射 | 说明 |
| --- | --- | --- | --- | --- |
| `model` | string | 是 | `model` | 视频模型 ID，如 `seedance-2.6-flash-anci`（默认，按次）、`minimax-h3`、`seedance-2.6-flash-anmiao`、`kling-v4.5-preview`、`grok-imagine-video-1.5-preview`。 |
| `prompt` | string | 是 | `prompt` | 视频提示词。 |
| `images` | media[] | 否 | `params.image_urls` / `params.first_frame_url` / `params.last_frame_url` / `params.reference_image_urls` | 显式 role 图片输入，传公网 URL。 |
| `videos` | media[] | 否 | `params.video_urls` / `params.reference_video_urls` | 参考视频，传公网 URL。 |
| `audios` | media[] | 否 | `params.audio_urls` / `params.reference_audio_urls` | 参考音频，传公网 URL。 |
| `duration` | integer | 否 | `params.duration` / `params.seconds` | 时长秒数。 |
| `aspectRatio` | string | 否 | `params.aspect_ratio` / `params.ratio` | 画幅比例，如 `16:9`、`9:16`。 |
| `resolution` | string | 否 | `params.resolution` | 分辨率档位，如 `480p`、`720p`、`1080p`、`2K`。 |
| `generateAudio` | boolean | 否 | `params.generate_audio` | 是否生成音频。 |
| `watermark` | boolean | 否 | `params.watermark` | 水印开关。 |
| `providerOptions` | object | 否 | provider-specific fields | 插件命名空间内的厂商扩展字段。 |

## 语音（massai-audio）统一字段映射

| 统一字段 | 类型 | 必填 | 上游映射 | 说明 |
| --- | --- | --- | --- | --- |
| `model` | string | 是 | `model` | 语音模型 ID，如 `doubao-seed-tts-3.0`（默认）、`doubao-tts-2.0`、`speech-2.8`。 |
| `prompt` | string | 是 | `prompt` | 待合成文本。 |
| `providerOptions` | object | 否 | `params.voice` / `params.speaker` / `params.voice_id` / `params.format` / `params.response_format` / `params.speed` / `params.speech_rate` / `params.instructions` | 音色按厂商分命名空间：豆包用 speaker 音色 ID，MiniMax `speech-2.8` 用 voice_id（含克隆音色）；三别名同值发送。未指定音色时豆包默认 `zh_female_shuangkuaisisi_moon_bigtts`，`speech-2.8` 默认 `male-qn-qingse`。格式默认 `mp3`，语速默认 1。 |

## 响应

创建响应返回 `task_id`（容错 `taskId` / `id` / `data.task_id` 等形态）。轮询响应以 `state`（容错 `status` / `data.state`）表达状态：`pending`、`running` 继续轮询，`success` 成功，`failed` 失败并取 `error.message` / `error_message` / `fail_reason` / `message` 作为错误信息。成功结果 URL 容错解析 `result_url` / `video_url` / `audio_url` / `output_url` / `url` 以及 `data` / `result` / `output` / `results` / `outputs` 嵌套形态，结果为临时 URL，由宿主立即下载持久化。

`params` 的逐模型确切字段名待用真实密钥实测后收敛；当前发送语义等价的常用别名，由上游各模型适配器取自己认识的字段。

<!-- YINGCE_MANIFEST_CONTRACT_START -->
## Manifest 完整接口定义

以下 JSON 与插件包内实际 `manifest.json` 逐字段一致，覆盖插件身份、权限、配置、鉴权、参数、校验、创建、Agent、查询、取消、结果下载、响应和 Agent 响应映射。`documentation` 字段的值就是当前完整文档；为避免文档在自身内部无限递归，JSON 中仅用等义占位文本表示正文。

```json
{
  "apiVersion": "yingce.plugin/v2",
  "id": "massai-media",
  "name": "MassAI 统一异步媒体",
  "version": "1.0.0",
  "author": "MassAI / 影策",
  "description": "MassAI 统一异步媒体协议：视频（massai-video）与语音（massai-audio）共用 POST /v1/media/generate + GET /v1/media/status。",
  "permissions": [
    "generation.run",
    "media.read"
  ],
  "configuration": {
    "fields": [
      {
        "name": "apiKey",
        "type": "secret",
        "label": "API Key",
        "required": true
      }
    ]
  },
  "contributes": {
    "providers": [
      {
        "id": "massai-video",
        "label": "MassAI 视频",
        "capabilities": [
          "video"
        ],
        "scopes": [
          "admin.system-channel",
          "user.custom-channel",
          "canvas",
          "creation",
          "agent"
        ],
        "baseUrl": "https://api.vv666.ai",
        "requiresPublicMediaUrls": true,
        "auth": {
          "type": "bearer",
          "field": "apiKey"
        },
        "videoReferences": {
          "layout": "image-urls",
          "token": "参考图{n}"
        },
        "parameters": [
          {
            "name": "model",
            "type": "string",
            "required": true,
            "mapping": "model",
            "description": "MassAI 视频模型 ID，如 seedance-2.6-flash-anci、minimax-h3、kling-v4.5-preview、grok-imagine-video-1.5-preview。"
          },
          {
            "name": "prompt",
            "type": "string",
            "required": true,
            "mapping": "prompt",
            "description": "视频提示词。"
          },
          {
            "name": "images",
            "type": "media[]",
            "required": false,
            "mapping": "params.image_urls/first_frame_url/last_frame_url/reference_image_urls",
            "description": "显式 role 图片输入：首帧、尾帧或参考图，传公网 URL。"
          },
          {
            "name": "videos",
            "type": "media[]",
            "required": false,
            "mapping": "params.video_urls/reference_video_urls",
            "description": "参考视频，传公网 URL。"
          },
          {
            "name": "audios",
            "type": "media[]",
            "required": false,
            "mapping": "params.audio_urls/reference_audio_urls",
            "description": "参考音频，传公网 URL。"
          },
          {
            "name": "duration",
            "type": "integer",
            "required": false,
            "mapping": "params.duration/seconds",
            "description": "时长秒数。"
          },
          {
            "name": "aspectRatio",
            "type": "string",
            "required": false,
            "mapping": "params.aspect_ratio/ratio",
            "description": "画幅比例，如 16:9、9:16。"
          },
          {
            "name": "resolution",
            "type": "string",
            "required": false,
            "mapping": "params.resolution",
            "description": "分辨率档位，如 480p、720p、1080p、2K。"
          },
          {
            "name": "generateAudio",
            "type": "boolean",
            "required": false,
            "mapping": "params.generate_audio",
            "description": "是否生成音频。"
          },
          {
            "name": "watermark",
            "type": "boolean",
            "required": false,
            "mapping": "params.watermark",
            "description": "水印开关。"
          },
          {
            "name": "providerOptions",
            "type": "object",
            "required": false,
            "mapping": "provider-specific fields",
            "description": "插件命名空间内的厂商扩展字段。"
          }
        ],
        "create": {
          "method": "POST",
          "path": "/v1/media/generate",
          "contentType": "application/json",
          "body": {
            "model": {
              "$ref": "request.model"
            },
            "prompt": {
              "$ref": "request.prompt"
            },
            "params": {
              "duration": {
                "$omitEmpty": {
                  "$if": {
                    "condition": {
                      "$gt": [
                        {
                          "$ref": "request.duration"
                        },
                        0
                      ]
                    },
                    "then": {
                      "$ref": "request.duration"
                    },
                    "else": null
                  }
                }
              },
              "seconds": {
                "$omitEmpty": {
                  "$if": {
                    "condition": {
                      "$gt": [
                        {
                          "$ref": "request.duration"
                        },
                        0
                      ]
                    },
                    "then": {
                      "$ref": "request.duration"
                    },
                    "else": null
                  }
                }
              },
              "aspect_ratio": {
                "$omitEmpty": {
                  "$ref": "request.aspectRatio"
                }
              },
              "ratio": {
                "$omitEmpty": {
                  "$ref": "request.aspectRatio"
                }
              },
              "resolution": {
                "$omitEmpty": {
                  "$ref": "request.resolution"
                }
              },
              "generate_audio": {
                "$ref": "request.generateAudio"
              },
              "watermark": {
                "$ref": "request.watermark"
              },
              "image_urls": {
                "$omitEmpty": {
                  "$map": {
                    "from": {
                      "$sortByOrder": {
                        "$ref": "request.images"
                      }
                    },
                    "as": "media",
                    "in": {
                      "$ref": "media.value"
                    }
                  }
                }
              },
              "reference_image_urls": {
                "$omitEmpty": {
                  "$map": {
                    "from": {
                      "$filter": {
                        "from": {
                          "$sortByOrder": {
                            "$ref": "request.images"
                          }
                        },
                        "as": "media",
                        "where": {
                          "$in": [
                            {
                              "$ref": "media.role"
                            },
                            [
                              "reference_image"
                            ]
                          ]
                        }
                      }
                    },
                    "as": "media",
                    "in": {
                      "$ref": "media.value"
                    }
                  }
                }
              },
              "first_frame_url": {
                "$omitEmpty": {
                  "$first": {
                    "$map": {
                      "from": {
                        "$filter": {
                          "from": {
                            "$sortByOrder": {
                              "$ref": "request.images"
                            }
                          },
                          "as": "media",
                          "where": {
                            "$eq": [
                              {
                                "$ref": "media.role"
                              },
                              "first_frame"
                            ]
                          }
                        }
                      },
                      "as": "media",
                      "in": {
                        "$ref": "media.value"
                      }
                    }
                  }
                }
              },
              "last_frame_url": {
                "$omitEmpty": {
                  "$first": {
                    "$map": {
                      "from": {
                        "$filter": {
                          "from": {
                            "$sortByOrder": {
                              "$ref": "request.images"
                            }
                          },
                          "as": "media",
                          "where": {
                            "$eq": [
                              {
                                "$ref": "media.role"
                              },
                              "last_frame"
                            ]
                          }
                        }
                      },
                      "as": "media",
                      "in": {
                        "$ref": "media.value"
                      }
                    }
                  }
                }
              },
              "video_urls": {
                "$omitEmpty": {
                  "$map": {
                    "from": {
                      "$sortByOrder": {
                        "$ref": "request.videos"
                      }
                    },
                    "as": "media",
                    "in": {
                      "$ref": "media.value"
                    }
                  }
                }
              },
              "reference_video_urls": {
                "$omitEmpty": {
                  "$map": {
                    "from": {
                      "$sortByOrder": {
                        "$ref": "request.videos"
                      }
                    },
                    "as": "media",
                    "in": {
                      "$ref": "media.value"
                    }
                  }
                }
              },
              "audio_urls": {
                "$omitEmpty": {
                  "$map": {
                    "from": {
                      "$sortByOrder": {
                        "$ref": "request.audios"
                      }
                    },
                    "as": "media",
                    "in": {
                      "$ref": "media.value"
                    }
                  }
                }
              },
              "reference_audio_urls": {
                "$omitEmpty": {
                  "$map": {
                    "from": {
                      "$sortByOrder": {
                        "$ref": "request.audios"
                      }
                    },
                    "as": "media",
                    "in": {
                      "$ref": "media.value"
                    }
                  }
                }
              }
            }
          }
        },
        "poll": {
          "method": "GET",
          "path": "/v1/media/status",
          "query": {
            "task_id": {
              "$ref": "taskId"
            }
          }
        },
        "response": {
          "taskId": {
            "$coalesce": [
              {
                "$ref": "response.task_id"
              },
              {
                "$ref": "response.taskId"
              },
              {
                "$ref": "response.id"
              },
              {
                "$ref": "response.data.task_id"
              },
              {
                "$ref": "response.data.id"
              },
              {
                "$ref": "taskId"
              }
            ]
          },
          "status": {
            "$coalesce": [
              {
                "$ref": "response.state"
              },
              {
                "$ref": "response.status"
              },
              {
                "$ref": "response.data.state"
              },
              {
                "$ref": "response.data.status"
              },
              "pending"
            ]
          },
          "message": {
            "$coalesce": [
              {
                "$ref": "response.error.message"
              },
              {
                "$ref": "response.error_message"
              },
              {
                "$ref": "response.fail_reason"
              },
              {
                "$ref": "response.data.error.message"
              },
              {
                "$ref": "response.message"
              },
              {
                "$ref": "response.msg"
              }
            ]
          },
          "videos": {
            "$coalesce": [
              {
                "$ref": "response.result_url"
              },
              {
                "$ref": "response.video_url"
              },
              {
                "$ref": "response.output_url"
              },
              {
                "$ref": "response.url"
              },
              {
                "$ref": "response.data.result_url"
              },
              {
                "$ref": "response.data.video_url"
              },
              {
                "$ref": "response.data.output_url"
              },
              {
                "$ref": "response.data.url"
              },
              {
                "$ref": "response.result.result_url"
              },
              {
                "$ref": "response.result.video_url"
              },
              {
                "$ref": "response.result.output_url"
              },
              {
                "$ref": "response.result.url"
              },
              {
                "$ref": "response.output.result_url"
              },
              {
                "$ref": "response.output.video_url"
              },
              {
                "$ref": "response.output.output_url"
              },
              {
                "$ref": "response.output.url"
              },
              {
                "$ref": "response.data.result.result_url"
              },
              {
                "$ref": "response.data.result.video_url"
              },
              {
                "$ref": "response.data.result.output_url"
              },
              {
                "$ref": "response.data.result.url"
              },
              {
                "$ref": "response.data.output.result_url"
              },
              {
                "$ref": "response.data.output.video_url"
              },
              {
                "$ref": "response.data.output.output_url"
              },
              {
                "$ref": "response.data.output.url"
              },
              {
                "$ref": "response.output"
              },
              {
                "$ref": "response.result"
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.results"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.outputs"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.data.results"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.data.outputs"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              }
            ]
          },
          "resultEphemeral": true
        }
      },
      {
        "id": "massai-audio",
        "label": "MassAI 语音",
        "capabilities": [
          "audio"
        ],
        "scopes": [
          "admin.system-channel",
          "user.custom-channel",
          "canvas",
          "creation",
          "agent"
        ],
        "baseUrl": "https://api.vv666.ai",
        "requiresPublicMediaUrls": false,
        "auth": {
          "type": "bearer",
          "field": "apiKey"
        },
        "parameters": [
          {
            "name": "model",
            "type": "string",
            "required": true,
            "mapping": "model",
            "description": "MassAI 语音模型 ID，如 doubao-seed-tts-3.0、doubao-tts-2.0、speech-2.8。"
          },
          {
            "name": "prompt",
            "type": "string",
            "required": true,
            "mapping": "prompt",
            "description": "待合成文本。"
          },
          {
            "name": "providerOptions",
            "type": "object",
            "required": false,
            "mapping": "params.voice/speaker/voice_id/format/speed",
            "description": "可通过 massai-audio.voice 指定音色（豆包 speaker 或 MiniMax voice_id，按模型厂商命名空间）、massai-audio.format 指定格式、massai-audio.speed 指定语速。"
          }
        ],
        "create": {
          "method": "POST",
          "path": "/v1/media/generate",
          "contentType": "application/json",
          "body": {
            "model": {
              "$ref": "request.model"
            },
            "prompt": {
              "$ref": "request.prompt"
            },
            "params": {
              "voice": {
                "$coalesce": [
                  {
                    "$if": {
                      "condition": {
                        "$ne": [
                          {
                            "$ref": "request.extra.audioVoice"
                          },
                          "alloy"
                        ]
                      },
                      "then": {
                        "$ref": "request.extra.audioVoice"
                      },
                      "else": null
                    }
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.voice"
                  },
                  {
                    "$switch": {
                      "cases": [
                        {
                          "when": {
                            "$eq": [
                              {
                                "$ref": "request.model"
                              },
                              "speech-2.8"
                            ]
                          },
                          "then": "male-qn-qingse"
                        }
                      ],
                      "default": "zh_female_shuangkuaisisi_moon_bigtts"
                    }
                  }
                ]
              },
              "speaker": {
                "$coalesce": [
                  {
                    "$if": {
                      "condition": {
                        "$ne": [
                          {
                            "$ref": "request.extra.audioVoice"
                          },
                          "alloy"
                        ]
                      },
                      "then": {
                        "$ref": "request.extra.audioVoice"
                      },
                      "else": null
                    }
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.voice"
                  },
                  {
                    "$switch": {
                      "cases": [
                        {
                          "when": {
                            "$eq": [
                              {
                                "$ref": "request.model"
                              },
                              "speech-2.8"
                            ]
                          },
                          "then": "male-qn-qingse"
                        }
                      ],
                      "default": "zh_female_shuangkuaisisi_moon_bigtts"
                    }
                  }
                ]
              },
              "voice_id": {
                "$coalesce": [
                  {
                    "$if": {
                      "condition": {
                        "$ne": [
                          {
                            "$ref": "request.extra.audioVoice"
                          },
                          "alloy"
                        ]
                      },
                      "then": {
                        "$ref": "request.extra.audioVoice"
                      },
                      "else": null
                    }
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.voice"
                  },
                  {
                    "$switch": {
                      "cases": [
                        {
                          "when": {
                            "$eq": [
                              {
                                "$ref": "request.model"
                              },
                              "speech-2.8"
                            ]
                          },
                          "then": "male-qn-qingse"
                        }
                      ],
                      "default": "zh_female_shuangkuaisisi_moon_bigtts"
                    }
                  }
                ]
              },
              "format": {
                "$coalesce": [
                  {
                    "$ref": "request.extra.audioFormat"
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.format"
                  },
                  "mp3"
                ]
              },
              "response_format": {
                "$coalesce": [
                  {
                    "$ref": "request.extra.audioFormat"
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.format"
                  },
                  "mp3"
                ]
              },
              "speed": {
                "$coalesce": [
                  {
                    "$if": {
                      "condition": {
                        "$ne": [
                          {
                            "$toFloat": {
                              "$ref": "request.extra.audioSpeed"
                            }
                          },
                          0
                        ]
                      },
                      "then": {
                        "$toFloat": {
                          "$ref": "request.extra.audioSpeed"
                        }
                      },
                      "else": null
                    }
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.speed"
                  },
                  1
                ]
              },
              "speech_rate": {
                "$coalesce": [
                  {
                    "$if": {
                      "condition": {
                        "$ne": [
                          {
                            "$toFloat": {
                              "$ref": "request.extra.audioSpeed"
                            }
                          },
                          0
                        ]
                      },
                      "then": {
                        "$toFloat": {
                          "$ref": "request.extra.audioSpeed"
                        }
                      },
                      "else": null
                    }
                  },
                  {
                    "$ref": "request.providerOptions.massai-audio.speed"
                  },
                  1
                ]
              },
              "instructions": {
                "$omitEmpty": {
                  "$coalesce": [
                    {
                      "$ref": "request.extra.audioInstructions"
                    },
                    {
                      "$ref": "request.providerOptions.massai-audio.instructions"
                    }
                  ]
                }
              }
            }
          }
        },
        "poll": {
          "method": "GET",
          "path": "/v1/media/status",
          "query": {
            "task_id": {
              "$ref": "taskId"
            }
          }
        },
        "response": {
          "taskId": {
            "$coalesce": [
              {
                "$ref": "response.task_id"
              },
              {
                "$ref": "response.taskId"
              },
              {
                "$ref": "response.id"
              },
              {
                "$ref": "response.data.task_id"
              },
              {
                "$ref": "response.data.id"
              },
              {
                "$ref": "taskId"
              }
            ]
          },
          "status": {
            "$coalesce": [
              {
                "$ref": "response.state"
              },
              {
                "$ref": "response.status"
              },
              {
                "$ref": "response.data.state"
              },
              {
                "$ref": "response.data.status"
              },
              "pending"
            ]
          },
          "message": {
            "$coalesce": [
              {
                "$ref": "response.error.message"
              },
              {
                "$ref": "response.error_message"
              },
              {
                "$ref": "response.fail_reason"
              },
              {
                "$ref": "response.data.error.message"
              },
              {
                "$ref": "response.message"
              },
              {
                "$ref": "response.msg"
              }
            ]
          },
          "audios": {
            "$coalesce": [
              {
                "$ref": "response.result_url"
              },
              {
                "$ref": "response.audio_url"
              },
              {
                "$ref": "response.output_url"
              },
              {
                "$ref": "response.url"
              },
              {
                "$ref": "response.data.result_url"
              },
              {
                "$ref": "response.data.audio_url"
              },
              {
                "$ref": "response.data.output_url"
              },
              {
                "$ref": "response.data.url"
              },
              {
                "$ref": "response.result.result_url"
              },
              {
                "$ref": "response.result.audio_url"
              },
              {
                "$ref": "response.result.output_url"
              },
              {
                "$ref": "response.result.url"
              },
              {
                "$ref": "response.output.result_url"
              },
              {
                "$ref": "response.output.audio_url"
              },
              {
                "$ref": "response.output.output_url"
              },
              {
                "$ref": "response.output.url"
              },
              {
                "$ref": "response.data.result.result_url"
              },
              {
                "$ref": "response.data.result.audio_url"
              },
              {
                "$ref": "response.data.result.output_url"
              },
              {
                "$ref": "response.data.result.url"
              },
              {
                "$ref": "response.data.output.result_url"
              },
              {
                "$ref": "response.data.output.audio_url"
              },
              {
                "$ref": "response.data.output.output_url"
              },
              {
                "$ref": "response.data.output.url"
              },
              {
                "$ref": "response.output"
              },
              {
                "$ref": "response.result"
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.results"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.outputs"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.data.results"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              },
              {
                "$map": {
                  "from": {
                    "$ref": "response.data.outputs"
                  },
                  "as": "item",
                  "in": {
                    "$coalesce": [
                      {
                        "$ref": "item.url"
                      },
                      {
                        "$ref": "item.result_url"
                      },
                      {
                        "$ref": "item.video_url"
                      },
                      {
                        "$ref": "item.audio_url"
                      },
                      {
                        "$ref": "item.output_url"
                      }
                    ]
                  }
                }
              }
            ]
          },
          "resultEphemeral": true
        }
      }
    ]
  },
  "documentation": "<当前插件的完整 documentation，由 README.md 与 docs/interface.md 拼接而成；为避免 JSON 递归，此处不重复展开正文。>"
}
```
<!-- YINGCE_MANIFEST_CONTRACT_END -->
