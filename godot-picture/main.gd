extends Node3D
var frames := 0
func box(size: Vector3, at: Vector3, color: Color) -> void:
	var m := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = size
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	b.material = mat
	m.mesh = b
	m.position = at
	add_child(m)
func _ready() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = ProceduralSkyMaterial.new()
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.ssao_enabled = true
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-25, 40, 0)
	sun.shadow_enabled = true
	sun.light_color = Color(1.0, 0.8, 0.6)
	add_child(sun)
	box(Vector3(40, 0.2, 40), Vector3(0, -0.1, 0), Color(0.3, 0.45, 0.2))
	box(Vector3(3, 2, 3), Vector3(0, 1, 0), Color(0.5, 0.3, 0.2))
	box(Vector3(1, 4, 1), Vector3(-4, 2, -2), Color(0.2, 0.35, 0.15))
	var cam := Camera3D.new()
	add_child(cam)
	cam.look_at_from_position(Vector3(6, 3, 8), Vector3(0, 1, 0))
func _process(_d: float) -> void:
	frames += 1
	if frames == 12:
		get_viewport().get_texture().get_image().save_png("res://shot.png")
		print("RESULT saved, drawn by ", RenderingServer.get_video_adapter_name(), " with ", RenderingServer.get_current_rendering_method())
		get_tree().quit()
